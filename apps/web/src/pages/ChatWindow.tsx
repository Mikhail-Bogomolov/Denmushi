import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, Chat, Message, CHAT_TYPE_GROUP, CHAT_TYPE_SAVED, MSG_TYPE_PHOTO, QUICK_REACTIONS, WSEvent } from '@/api/client';
import { BeetleIcon, BeetleLogo } from '@/components/BeetleIcon';
import { ChatAvatar } from '@/components/ChatAvatar';
import { UserAvatar } from '@/components/UserAvatar';
import { useAuth } from '@/store/auth';
import { beetleVariantFromId } from '@/utils/avatars';
import { clampMenuPosition } from '@/utils/menuPosition';
import { ConfirmModal, useModalKeys } from '@/components/ConfirmModal';
import { Icon } from '@/components/Icon';
import { Tooltip } from '@/components/Tooltip';
import { getChatDefaultTitle, getChatDisplayTitle } from '@/utils/chatTitle';
import { meshService } from '@/mesh';
import { meshDeliveryLabel, meshEnvelopeToMessage } from '@/mesh/utils';
import './ChatWindow.css';

interface Props {
  chat: Chat | null;
  onTypingChange?: (chatId: string, isTyping: boolean) => void;
  onNewChat?: () => void;
  onChatUpdate?: (chat: Chat) => void;
  onMessagesLoaded?: (chatId: string) => void;
}

type InputMode =
  | { kind: 'compose' }
  | { kind: 'reply'; message: Message }
  | { kind: 'edit'; message: Message };

interface ContextMenu {
  message: Message;
  x: number;
  y: number;
}

export function ChatWindow({ chat, onTypingChange, onChatUpdate, onMessagesLoaded }: Props) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [inputMode, setInputMode] = useState<InputMode>({ kind: 'compose' });
  const [contextMenu, setContextMenu] = useState<ContextMenu | null>(null);
  const [forwardMsg, setForwardMsg] = useState<Message | null>(null);
  const [forwardChats, setForwardChats] = useState<Chat[]>([]);
  const [peerTyping, setPeerTyping] = useState(false);
  const [chatSearch, setChatSearch] = useState('');
  const [showChatSearch, setShowChatSearch] = useState(false);
  const [showChatMenu, setShowChatMenu] = useState(false);
  const [showChatSettings, setShowChatSettings] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [savingTitle, setSavingTitle] = useState(false);
  const [settingsError, setSettingsError] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState<{ message: Message; forEveryone: boolean } | null>(null);
  const [deletingMessage, setDeletingMessage] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [clearConfirm, setClearConfirm] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [meshHint, setMeshHint] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const settingsInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout>>();
  const lastTypingSentRef = useRef(0);
  const onTypingChangeRef = useRef(onTypingChange);
  const onMessagesLoadedRef = useRef(onMessagesLoaded);
  const [menuPosition, setMenuPosition] = useState<{ x: number; y: number } | null>(null);

  onTypingChangeRef.current = onTypingChange;
  onMessagesLoadedRef.current = onMessagesLoaded;

  const PAGE_SIZE = 50;

  const loadMessages = useCallback(async (chatId: string, before?: string) => {
    const res = await api.getMessages(chatId, { limit: PAGE_SIZE, before });
    const batch = res.messages ?? [];
    if (before) {
      setMessages((prev) => [...batch, ...prev]);
      setHasMore(batch.length >= PAGE_SIZE);
    } else {
      setMessages(batch);
      setHasMore(batch.length >= PAGE_SIZE);
      onMessagesLoadedRef.current?.(chatId);
    }
  }, []);

  const patchMessage = useCallback(async (chatId: string, messageId: string) => {
    try {
      const msg = await api.getMessage(chatId, messageId);
      setMessages((prev) => {
        const idx = prev.findIndex((m) => m.id === messageId);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = msg;
          return next;
        }
        return [...prev, msg];
      });
    } catch {
      /* message may have been deleted */
    }
  }, []);

  useEffect(() => {
    if (!chat) return;
    setMessages([]);
    setHasMore(false);
    setInputMode({ kind: 'compose' });
    setText('');
    loadMessages(chat.id).catch(() => setMessages([]));
  }, [chat?.id, loadMessages]);

  useEffect(() => {
    if (!chat) return;

    const unsub = api.subscribeWS((event: WSEvent) => {
      if (event.chat_id !== chat.id) return;

      if (event.type === 'chat_cleared') {
        setMessages([]);
        return;
      }

      if (event.type === 'typing' && event.user_id && event.user_id !== user?.id) {
        setPeerTyping(true);
        onTypingChangeRef.current?.(chat.id, true);
        if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
        typingTimerRef.current = setTimeout(() => {
          setPeerTyping(false);
          onTypingChangeRef.current?.(chat.id, false);
        }, 3000);
        return;
      }

      if (event.type === 'new_message' && event.message_id) {
        patchMessage(chat.id, event.message_id);
        return;
      }

      if ((event.type === 'message_updated' || event.type === 'message_edited') && event.message_id) {
        patchMessage(chat.id, event.message_id);
        return;
      }

      if (event.type === 'message_deleted' && event.message_id) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === event.message_id
              ? { ...m, deleted_at: new Date().toISOString(), content: '', reply_preview: undefined, reactions: [] }
              : m,
          ),
        );
      }
    });

    return () => {
      unsub();
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      onTypingChangeRef.current?.(chat.id, false);
    };
  }, [chat?.id, user?.id, patchMessage]);

  useEffect(() => {
    if (!chat) return;
    return meshService.onMessage((env) => {
      if (env.chat_id !== chat.id) return;
      setMessages((prev) => {
        if (prev.some((m) => m.id === env.id)) return prev;
        return [...prev, meshEnvelopeToMessage(env)];
      });
    });
  }, [chat?.id]);

  useEffect(() => {
    if (!chat) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 0);
    return () => clearTimeout(timer);
  }, [chat?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    const close = () => {
      setContextMenu(null);
      setMenuPosition(null);
    };
    window.addEventListener('click', close);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, []);

  useLayoutEffect(() => {
    if (!contextMenu || !menuRef.current) {
      setMenuPosition(null);
      return;
    }
    const { offsetWidth, offsetHeight } = menuRef.current;
    setMenuPosition(clampMenuPosition(contextMenu.x, contextMenu.y, offsetWidth, offsetHeight));
  }, [contextMenu]);

  const isOwn = (msg: Message) => user?.id === msg.sender_id;

  const senderAvatar = (msg: Message) => {
    if (isOwn(msg)) {
      return { avatarUrl: user?.avatar_url, displayName: user?.display_name, seed: user?.id };
    }
    if (msg.sender_avatar || msg.sender_name) {
      return {
        avatarUrl: msg.sender_avatar,
        displayName: msg.sender_name || 'Участник',
        seed: msg.sender_id,
      };
    }
    if (!chat) return { avatarUrl: undefined, displayName: 'Собеседник', seed: msg.sender_id };
    return {
      avatarUrl: chat.peer?.avatar_url,
      displayName: chat.peer?.display_name || 'Собеседник',
      seed: chat.peer?.id || msg.sender_id,
    };
  };

  const isGroupChat = chat?.type === CHAT_TYPE_GROUP;

  const loadEarlier = async () => {
    if (!chat || loadingMore || !hasMore || messages.length === 0) return;
    setLoadingMore(true);
    try {
      await loadMessages(chat.id, messages[0].id);
    } finally {
      setLoadingMore(false);
    }
  };

  const handleSend = async () => {
    if (!chat || !text.trim() || sending) return;
    setSending(true);
    try {
      if (inputMode.kind === 'edit') {
        const updated = await api.editMessage(chat.id, inputMode.message.id, text.trim());
        setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        setInputMode({ kind: 'compose' });
      } else {
        const replyTo = inputMode.kind === 'reply' ? inputMode.message.id : undefined;
        const content = text.trim();
        let msg: Message;
        try {
          msg = await api.sendMessage(chat.id, content, { replyTo });
          setMeshHint('');
        } catch {
          const { mode, envelope } = await meshService.sendMessage(chat.id, content, chat.peer?.id);
          if (!envelope) throw new Error('Не удалось отправить сообщение');
          msg = meshEnvelopeToMessage(envelope);
          const hint = meshDeliveryLabel(mode);
          setMeshHint(hint);
          if (hint) setTimeout(() => setMeshHint(''), 5000);
        }
        setMessages((prev) => [...prev, msg]);
        setInputMode({ kind: 'compose' });
      }
      setText('');
    } finally {
      setSending(false);
    }
  };

  const handleContextMenu = (e: React.MouseEvent, message: Message) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ message, x: e.clientX, y: e.clientY });
  };

  const startReply = (msg: Message) => {
    setInputMode({ kind: 'reply', message: msg });
    setContextMenu(null);
    inputRef.current?.focus();
  };

  const startEdit = (msg: Message) => {
    setInputMode({ kind: 'edit', message: msg });
    setText(msg.content || '');
    setContextMenu(null);
    inputRef.current?.focus();
  };

  const handleDelete = (msg: Message, forEveryone: boolean) => {
    setContextMenu(null);
    setDeleteConfirm({ message: msg, forEveryone });
  };

  const confirmDeleteMessage = async () => {
    if (!chat || !deleteConfirm) return;
    setDeletingMessage(true);
    try {
      await api.deleteMessage(chat.id, deleteConfirm.message.id, deleteConfirm.forEveryone);
      setDeleteConfirm(null);
      if (deleteConfirm.forEveryone) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === deleteConfirm.message.id
              ? { ...m, deleted_at: new Date().toISOString(), content: '', reply_preview: undefined, reactions: [] }
              : m,
          ),
        );
      }
    } finally {
      setDeletingMessage(false);
    }
  };

  const handleCopy = (msg: Message) => {
    if (msg.content) navigator.clipboard.writeText(msg.content);
    setContextMenu(null);
  };

  const handleReaction = async (msg: Message, emoji: string) => {
    if (!chat) return;
    setContextMenu(null);
    const updated = await api.toggleReaction(chat.id, msg.id, emoji);
    setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
  };

  const openForward = async (msg: Message) => {
    setContextMenu(null);
    setForwardMsg(msg);
    const res = await api.getChats();
    setForwardChats(res.chats.filter((c) => c.id !== chat?.id));
  };

  const doForward = async (targetChatId: string) => {
    if (!chat || !forwardMsg) return;
    await api.forwardMessage(chat.id, forwardMsg.id, targetChatId);
    setForwardMsg(null);
  };

  const confirmClearHistory = async () => {
    if (!chat || clearing) return;
    setClearing(true);
    try {
      await api.clearChatHistory(chat.id);
      setMessages([]);
      setClearConfirm(false);
      setShowChatMenu(false);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Не удалось очистить историю');
    } finally {
      setClearing(false);
    }
  };

  const cancelInputMode = () => {
    setInputMode({ kind: 'compose' });
    setText('');
  };

  const handleTextChange = (value: string) => {
    setText(value);
    if (!chat || chat.type === CHAT_TYPE_SAVED) return;
    const now = Date.now();
    if (now - lastTypingSentRef.current > 2000) {
      lastTypingSentRef.current = now;
      api.setTyping(chat.id).catch(() => {});
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !chat || uploading) return;
    setUploading(true);
    try {
      const uploaded = await api.uploadFile(file);
      const msg = await api.sendMessage(chat.id, file.name, {
        type: uploaded.message_type,
        mediaUrl: uploaded.url,
      });
      setMessages((prev) => [...prev, msg]);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Не удалось отправить файл');
    } finally {
      setUploading(false);
    }
  };

  useEffect(() => {
    if (!showChatSettings) return;
    setSettingsError('');
    const timer = setTimeout(() => settingsInputRef.current?.focus(), 0);
    return () => clearTimeout(timer);
  }, [showChatSettings]);

  useModalKeys(showChatSettings, {
    onEscape: () => !savingTitle && setShowChatSettings(false),
    disabled: savingTitle,
  });

  useModalKeys(!!forwardMsg, {
    onEscape: () => setForwardMsg(null),
    onEnter: () => {
      if (forwardChats.length > 0 && chat && forwardMsg) {
        doForward(forwardChats[0].id);
      }
    },
  });

  const openChatSettings = () => {
    if (!chat) return;
    setTitleDraft(chat.title || '');
    setSettingsError('');
    setShowChatSettings(true);
    setShowChatMenu(false);
  };

  const saveChatTitle = async () => {
    if (!chat || savingTitle) return;
    setSavingTitle(true);
    setSettingsError('');
    try {
      const updated = await api.updateChat(chat.id, titleDraft.trim());
      onChatUpdate?.({ ...chat, ...updated, peer: chat.peer });
      setShowChatSettings(false);
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Не удалось сохранить');
    } finally {
      setSavingTitle(false);
    }
  };

  const filteredMessages = chatSearch.trim()
    ? (messages ?? []).filter((m) =>
        (m.content || '').toLowerCase().includes(chatSearch.toLowerCase()),
      )
    : (messages ?? []);

  const messageStatus = (msg: Message) => {
    const age = Date.now() - new Date(msg.created_at).getTime();
    if (age > 5000) return 'read';
    if (age > 1000) return 'delivered';
    return 'sent';
  };

  const groupReactions = (msg: Message) => {
    const map = new Map<string, number>();
    for (const r of msg.reactions ?? []) {
      map.set(r.emoji, (map.get(r.emoji) ?? 0) + 1);
    }
    return [...map.entries()];
  };

  if (!chat) {
    return (
      <div className="chat-window-empty">
        <div className="chat-window-empty-watermark" aria-hidden>
          <BeetleLogo size={240} />
        </div>
        <div className="chat-window-empty-content">
          <h2>Добро пожаловать в Denmushi!</h2>
          <p>Выберите контакт слева или создайте новый чат, чтобы начать общение.</p>
          <p className="chat-window-empty-hint">⭐ «Избранное» — ваши личные заметки и ссылки</p>
        </div>
      </div>
    );
  }

  const title = getChatDisplayTitle(chat);
  const placeholder =
    inputMode.kind === 'edit' ? 'Редактирование...' :
    chat.type === CHAT_TYPE_SAVED ? 'Запишите заметку для себя...' : 'Введите сообщение...';

  return (
    <div className="chat-window">
      <header className="chat-window-header">
        <ChatAvatar chat={chat} size="md" />
        <div className="chat-window-header-info">
          <h3>{title}</h3>
          {peerTyping && chat.type !== CHAT_TYPE_SAVED ? (
            <span className="chat-window-subtitle chat-window-subtitle--typing">печатает...</span>
          ) : chat.type === CHAT_TYPE_SAVED ? (
            <span className="chat-window-subtitle">Личные заметки — видите только вы</span>
          ) : null}
          {chat.is_trusted_circle && (
            <span className="trust-badge">
              <Icon name="shield" size={12} />
              Доверенный круг
            </span>
          )}
        </div>
        <div className="chat-window-header-actions">
          {chat.type !== CHAT_TYPE_SAVED && (
            <>
              <Tooltip label="Аудиозвонок (скоро)" placement="bottom" align="end">
                <button className="icon-btn icon-btn--ghost" disabled aria-label="Аудиозвонок">
                  <Icon name="phone" size={18} />
                </button>
              </Tooltip>
              <Tooltip label="Видеозвонок (скоро)" placement="bottom" align="end">
                <button className="icon-btn icon-btn--ghost" disabled aria-label="Видеозвонок">
                  <Icon name="video" size={18} />
                </button>
              </Tooltip>
            </>
          )}
          <Tooltip label="Поиск в чате" placement="bottom" align="end">
            <button
              className={`icon-btn icon-btn--ghost ${showChatSearch ? 'active' : ''}`}
              onClick={() => setShowChatSearch((v) => !v)}
              aria-label="Поиск в чате"
            >
              <Icon name="search" size={18} />
            </button>
          </Tooltip>
          <Tooltip label="Меню чата" placement="bottom" align="end">
            <button
              className="icon-btn icon-btn--ghost"
              onClick={() => setShowChatMenu((v) => !v)}
              aria-label="Меню чата"
            >
              <Icon name="more-vertical" size={18} />
            </button>
          </Tooltip>
        </div>
      </header>

      {showChatSearch && (
        <div className="chat-search-bar">
          <input
            className="input"
            placeholder="Поиск по сообщениям..."
            value={chatSearch}
            onChange={(e) => setChatSearch(e.target.value)}
            autoFocus
          />
          <button className="btn btn-ghost btn-icon" onClick={() => { setShowChatSearch(false); setChatSearch(''); }} aria-label="Закрыть поиск">
            <Icon name="x" size={18} />
          </button>
        </div>
      )}

      {showChatMenu && (
        <div className="chat-header-menu">
          <button onClick={openChatSettings}>Настройки чата</button>
          <button onClick={() => setShowChatMenu(false)}>Отключить уведомления</button>
          <button onClick={() => { setShowChatMenu(false); setClearConfirm(true); }}>Очистить историю</button>
        </div>
      )}

      {showChatSettings && createPortal(
        <div
          className="modal-overlay"
          onClick={() => !savingTitle && setShowChatSettings(false)}
        >
          <form
            className="modal-card chat-settings-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              saveChatTitle();
            }}
          >
            <h3>Настройки чата</h3>
            <p className="chat-settings-default">
              По умолчанию: <strong>{getChatDefaultTitle(chat)}</strong>
            </p>
            <label className="chat-settings-field">
              <span>Своё название</span>
              <input
                ref={settingsInputRef}
                className="input"
                type="text"
                placeholder={getChatDefaultTitle(chat)}
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                maxLength={100}
                autoFocus
              />
            </label>
            <p className="chat-settings-hint">Оставьте пустым, чтобы использовать имя по умолчанию</p>
            {settingsError && <p className="chat-settings-error">{settingsError}</p>}
            <div className="chat-settings-actions">
              <button type="submit" className="btn btn-premium" disabled={savingTitle}>
                {savingTitle ? 'Сохранение...' : 'Сохранить'}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setShowChatSettings(false)} disabled={savingTitle}>
                Отмена
              </button>
            </div>
          </form>
        </div>,
        document.body,
      )}

      <ConfirmModal
        open={!!deleteConfirm}
        title={deleteConfirm?.forEveryone ? 'Удалить у всех?' : 'Удалить сообщение?'}
        message={deleteConfirm?.forEveryone
          ? 'Сообщение будет удалено у всех участников чата.'
          : 'Сообщение будет удалено.'}
        confirmLabel="Удалить"
        danger
        loading={deletingMessage}
        onConfirm={confirmDeleteMessage}
        onCancel={() => setDeleteConfirm(null)}
      />

      <ConfirmModal
        open={clearConfirm}
        title="Очистить историю?"
        message="Все сообщения в этом чате будут удалены без возможности восстановления."
        confirmLabel="Очистить"
        danger
        loading={clearing}
        onConfirm={confirmClearHistory}
        onCancel={() => setClearConfirm(false)}
      />

      <div className="chat-messages chat-messages--branded">
        {hasMore && (
          <button
            type="button"
            className="chat-load-more"
            onClick={loadEarlier}
            disabled={loadingMore}
          >
            {loadingMore ? 'Загрузка...' : 'Загрузить ранее'}
          </button>
        )}
        <div className="chat-messages-watermark" aria-hidden>
          <BeetleLogo size={200} />
        </div>
        {(messages ?? []).length === 0 && !chatSearch && (
          <p className="chat-messages-empty">
            {chat.type === CHAT_TYPE_SAVED
              ? 'Здесь можно сохранять ссылки, идеи и заметки'
              : 'Напишите первое сообщение'}
          </p>
        )}
        {chatSearch && filteredMessages.length === 0 && (
          <p className="chat-messages-empty">Сообщений не найдено</p>
        )}
        {filteredMessages.map((msg) => {
          const own = isOwn(msg);
          const deleted = !!msg.deleted_at;
          return (
            <div
              key={msg.id}
              className={`message-row ${own ? 'own' : 'other'}`}
              onContextMenu={(e) => !deleted && handleContextMenu(e, msg)}
            >
              <UserAvatar {...senderAvatar(msg)} size="sm" className="message-avatar" />
              <div className="message-body">
              {isGroupChat && !own && !deleted && (
                <span className="message-sender-name">{senderAvatar(msg).displayName}</span>
              )}
              <div className={`message-bubble ${deleted ? 'deleted' : ''}`}>
                {msg.forwarded_from && (
                  <div className="message-forwarded">↪ Пересланное сообщение</div>
                )}
                {msg.reply_preview && !deleted && (
                  <div className="message-reply-preview">
                    <span className="message-reply-bar" />
                    <span>{msg.reply_preview.content}</span>
                  </div>
                )}
                {deleted ? (
                  <p className="message-deleted-text">Сообщение удалено</p>
                ) : msg.type === MSG_TYPE_PHOTO && msg.media_url ? (
                  <a href={msg.media_url} target="_blank" rel="noopener noreferrer" className="message-media-link">
                    <img src={msg.media_url} alt={msg.content || 'Фото'} className="message-image" />
                  </a>
                ) : msg.media_url ? (
                  <a href={msg.media_url} target="_blank" rel="noopener noreferrer" className="message-file-link">
                    <Icon name="paperclip" size={16} />
                    {msg.content || 'Файл'}
                  </a>
                ) : (
                  <p>{msg.content}</p>
                )}
                <div className="message-meta">
                  {msg.edited_at && <span className="message-edited">изменено</span>}
                  <time>{new Date(msg.created_at).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })}</time>
                  {own && !deleted && (
                    <span
                      className={`message-status message-status--${messageStatus(msg)}`}
                      title={messageStatus(msg) === 'read' ? 'Прочитано' : messageStatus(msg) === 'delivered' ? 'Доставлено' : 'Отправлено'}
                    >
                      {messageStatus(msg) === 'read' ? '✓✓' : '✓'}
                    </span>
                  )}
                </div>
                {!deleted && (
                  <div className="message-hover-actions">
                    {QUICK_REACTIONS.slice(0, 4).map((emoji) => (
                      <button key={emoji} className="message-react-btn" onClick={() => handleReaction(msg, emoji)}>
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {!deleted && groupReactions(msg).length > 0 && (
                <div className="message-reactions">
                  {groupReactions(msg).map(([emoji, count]) => (
                    <button
                      key={emoji}
                      className={`reaction-chip ${msg.reactions?.some((r) => r.user_id === user?.id && r.emoji === emoji) ? 'active' : ''}`}
                      onClick={() => handleReaction(msg, emoji)}
                    >
                      {emoji} {count}
                    </button>
                  ))}
                </div>
              )}
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {inputMode.kind !== 'compose' && (
        <div className="chat-compose-banner">
          <div className="chat-compose-banner-text">
            {inputMode.kind === 'reply' ? (
              <>Ответ на: <strong>{inputMode.message.content?.slice(0, 60)}</strong></>
            ) : (
              <>Редактирование сообщения</>
            )}
          </div>
          <button className="btn btn-ghost btn-icon chat-compose-cancel" onClick={cancelInputMode} aria-label="Отмена">
            <Icon name="x" size={18} />
          </button>
        </div>
      )}

      {meshHint && <p className="mesh-toast chat-mesh-toast">{meshHint}</p>}

      <footer className="chat-input-bar">
        <input
          ref={fileInputRef}
          type="file"
          className="chat-file-input"
          accept="image/*,video/*,.pdf,.doc,.docx,.txt,.zip"
          onChange={handleFileSelect}
          hidden
        />
        <Tooltip label="Прикрепить файл" placement="top" align="start">
          <button
            className="chat-input-attach"
            type="button"
            aria-label="Прикрепить файл"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading || inputMode.kind === 'edit'}
          >
            <Icon name="paperclip" size={20} />
          </button>
        </Tooltip>
        <div className="chat-input-wrap">
          <BeetleIcon variant={beetleVariantFromId(user?.id || 'me')} size={18} className="chat-input-beetle" />
          <textarea
            ref={inputRef}
            className="input chat-input-field chat-input-textarea"
            placeholder={placeholder}
            value={text}
            rows={1}
            onChange={(e) => handleTextChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            aria-label="Сообщение"
          />
        </div>
        <Tooltip label="Отправить" placement="top" align="end">
          <button className="btn btn-accent chat-send-btn" onClick={handleSend} disabled={sending || !text.trim()} aria-label="Отправить">
            <Icon name={inputMode.kind === 'edit' ? 'check' : 'send'} size={18} />
          </button>
        </Tooltip>
      </footer>

      {contextMenu && (
        <div
          ref={menuRef}
          className={`message-context-menu ${menuPosition ? 'message-context-menu--visible' : ''}`}
          style={{
            top: menuPosition?.y ?? contextMenu.y,
            left: menuPosition?.x ?? contextMenu.x,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <button onClick={() => startReply(contextMenu.message)}>↩ Ответить</button>
          {isOwn(contextMenu.message) && contextMenu.message.type === 0 && (
            <button onClick={() => startEdit(contextMenu.message)}>✎ Редактировать</button>
          )}
          <button onClick={() => handleCopy(contextMenu.message)}>📋 Копировать</button>
          <button onClick={() => openForward(contextMenu.message)}>↪ Переслать</button>
          <div className="context-menu-reactions">
            {QUICK_REACTIONS.map((emoji) => (
              <button key={emoji} onClick={() => handleReaction(contextMenu.message, emoji)}>{emoji}</button>
            ))}
          </div>
          {isOwn(contextMenu.message) && (
            <button className="danger" onClick={() => handleDelete(contextMenu.message, true)}>
              🗑 Удалить
            </button>
          )}
        </div>
      )}

      {forwardMsg && (
        <div className="modal-overlay" onClick={() => setForwardMsg(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3>Переслать в чат</h3>
            <p className="modal-preview">{forwardMsg.content?.slice(0, 100)}</p>
            <div className="forward-chat-list">
              {forwardChats.length === 0 ? (
                <p className="forward-empty">Нет других чатов</p>
              ) : (
                forwardChats.map((c) => (
                  <button key={c.id} type="button" className="forward-chat-item" onClick={() => doForward(c.id)}>
                    <ChatAvatar chat={c} size="sm" />
                    <span>{c.title || 'Чат'}</span>
                  </button>
                ))
              )}
            </div>
            <button type="button" className="btn btn-ghost modal-close" onClick={() => setForwardMsg(null)}>Отмена</button>
          </div>
        </div>
      )}
    </div>
  );
}
