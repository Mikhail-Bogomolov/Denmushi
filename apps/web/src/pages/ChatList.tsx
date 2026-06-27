import { useEffect, useMemo, useState } from 'react';
import { api, Chat, User, CHAT_TYPE_SAVED } from '@/api/client';
import { BeetleLogo } from '@/components/BeetleIcon';
import { ChatAvatar } from '@/components/ChatAvatar';
import { UserAvatar } from '@/components/UserAvatar';
import { Tooltip } from '@/components/Tooltip';
import { Icon } from '@/components/Icon';
import { MeshStatus } from '@/components/MeshStatus';
import { getChatDisplayTitle } from '@/utils/chatTitle';
import { formatChatListTime } from '@/utils/formatTime';
import { getPinnedChatIds, togglePinChat } from '@/utils/pinnedChats';
import { useAuth } from '@/store/auth';
import './ChatList.css';

interface Props {
  chats: Chat[];
  onReload: () => void;
  selectedId: string | null;
  onSelect: (chat: Chat) => void;
  onNavigate: (page: string) => void;
  onGoHome?: () => void;
  onChatCreated?: (chat: Chat) => void;
  typingChatIds?: Set<string>;
}

export function ChatList({ chats, onReload, selectedId, onSelect, onNavigate, onGoHome, onChatCreated, typingChatIds }: Props) {
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => getPinnedChatIds());
  const [showNewChat, setShowNewChat] = useState(false);
  const [newChatMode, setNewChatMode] = useState<'private' | 'group'>('private');
  const [groupTitle, setGroupTitle] = useState('');
  const [groupMembers, setGroupMembers] = useState<User[]>([]);
  const [userQuery, setUserQuery] = useState('');
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [searching, setSearching] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!showNewChat || userQuery.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      setSearching(true);
      api.searchUsers(userQuery)
        .then((res) => setSearchResults(res.users))
        .catch(() => setSearchResults([]))
        .finally(() => setSearching(false));
    }, 300);
    return () => clearTimeout(timer);
  }, [userQuery, showNewChat]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    const list = q
      ? chats.filter((c) => getChatDisplayTitle(c).toLowerCase().includes(q))
      : chats;
    const pinned = new Set(pinnedIds);
    return [...list].sort((a, b) => {
      const aPin = pinned.has(a.id) ? 1 : 0;
      const bPin = pinned.has(b.id) ? 1 : 0;
      if (aPin !== bPin) return bPin - aPin;
      if (a.type === CHAT_TYPE_SAVED && b.type !== CHAT_TYPE_SAVED) return -1;
      if (b.type === CHAT_TYPE_SAVED && a.type !== CHAT_TYPE_SAVED) return 1;
      return 0;
    });
  }, [chats, search, pinnedIds]);

  const resetNewChat = () => {
    setShowNewChat(false);
    setError('');
    setUserQuery('');
    setGroupTitle('');
    setGroupMembers([]);
    setNewChatMode('private');
  };

  const toggleGroupMember = (u: User) => {
    setGroupMembers((prev) =>
      prev.some((m) => m.id === u.id) ? prev.filter((m) => m.id !== u.id) : [...prev, u],
    );
  };

  const handleStartChat = async (peer: User) => {
    setCreating(true);
    setError('');
    try {
      const chat = await api.createPrivateChat(peer.id);
      onReload();
      onChatCreated?.(chat);
      onSelect(chat);
      resetNewChat();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось создать чат');
    } finally {
      setCreating(false);
    }
  };

  const handleCreateGroup = async () => {
    if (!groupTitle.trim() || groupMembers.length === 0) return;
    setCreating(true);
    setError('');
    try {
      const chat = await api.createGroupChat(groupTitle.trim(), groupMembers.map((m) => m.id));
      onReload();
      onChatCreated?.(chat);
      onSelect(chat);
      resetNewChat();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось создать группу');
    } finally {
      setCreating(false);
    }
  };

  const handleNewChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    if (newChatMode === 'group') {
      if (groupTitle.trim() && groupMembers.length > 0) {
        handleCreateGroup();
      } else if (searchResults.length > 0) {
        toggleGroupMember(searchResults[0]);
      }
      return;
    }
    if (searchResults.length > 0) {
      handleStartChat(searchResults[0]);
    }
  };

  const chatTitle = (chat: Chat) => getChatDisplayTitle(chat);

  const chatSubtitle = (chat: Chat) => {
    if (typingChatIds?.has(chat.id)) return 'печатает...';
    if (chat.type === CHAT_TYPE_SAVED) return 'Заметки для себя';
    const last = chat.last_message;
    if (last?.media_url) return last.content || 'Вложение';
    return last?.content || 'Нет сообщений';
  };

  return (
    <div className="chat-list">
      <header className="chat-list-brand">
        <button
          type="button"
          className="chat-list-brand-left chat-list-brand-btn"
          onClick={onGoHome}
          title="На главный экран"
        >
          <BeetleLogo size={36} />
          <div>
            <h1 className="chat-list-app-name">Denmushi</h1>
            <p className="chat-list-app-tagline">Мессенджер с доверием</p>
          </div>
        </button>
        <div className="chat-list-actions">
          <MeshStatus />
          <Tooltip label="Новый чат" placement="bottom" align="end">
            <button className="icon-btn" onClick={() => setShowNewChat(true)} aria-label="Новый чат">
              <Icon name="plus" size={18} />
            </button>
          </Tooltip>
          <Tooltip label="Панель доверия" placement="bottom" align="end">
            <button className="icon-btn icon-btn--trust" onClick={() => onNavigate('trust')} aria-label="Панель доверия">
              <Icon name="shield" size={18} />
            </button>
          </Tooltip>
          <Tooltip label="Настройки" placement="bottom" align="end">
            <button className="icon-btn" onClick={() => onNavigate('settings')} aria-label="Настройки">
              <UserAvatar
                avatarUrl={user?.avatar_url}
                displayName={user?.display_name}
                seed={user?.id}
                size="xs"
              />
            </button>
          </Tooltip>
        </div>
      </header>

      <div className="chat-list-search">
        <input
          className="input input-search"
          placeholder="Поиск по чатам..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {showNewChat && (
        <form className="new-chat-panel" onSubmit={handleNewChatSubmit}>
          <div className="new-chat-header">
            <h3>Новый чат</h3>
            <button type="button" className="btn btn-ghost btn-icon" onClick={resetNewChat} aria-label="Закрыть">
              <Icon name="x" size={18} />
            </button>
          </div>
          <div className="new-chat-tabs">
            <button
              type="button"
              className={`new-chat-tab ${newChatMode === 'private' ? 'active' : ''}`}
              onClick={() => setNewChatMode('private')}
            >
              Личный
            </button>
            <button
              type="button"
              className={`new-chat-tab ${newChatMode === 'group' ? 'active' : ''}`}
              onClick={() => setNewChatMode('group')}
            >
              Группа
            </button>
          </div>
          {newChatMode === 'group' && (
            <input
              className="input"
              placeholder="Название группы"
              value={groupTitle}
              onChange={(e) => setGroupTitle(e.target.value)}
            />
          )}
          <p className="new-chat-hint">
            {newChatMode === 'private' ? 'Найдите пользователя по @имени' : 'Добавьте участников по @имени'}
          </p>
          <input
            className="input"
            placeholder="ivan_petrov"
            value={userQuery}
            onChange={(e) => setUserQuery(e.target.value.replace(/^@/, ''))}
          />
          {searching && <p className="new-chat-status">Поиск...</p>}
          {error && <p className="new-chat-error">{error}</p>}
          {newChatMode === 'group' && groupMembers.length > 0 && (
            <div className="new-chat-selected">
              {groupMembers.map((m) => (
                <button key={m.id} type="button" className="new-chat-chip" onClick={() => toggleGroupMember(m)}>
                  {m.display_name} ×
                </button>
              ))}
            </div>
          )}
          <div className="new-chat-results">
            {searchResults.map((u) => (
              <button
                key={u.id}
                type="button"
                className="new-chat-user"
                onClick={() => newChatMode === 'private' ? handleStartChat(u) : toggleGroupMember(u)}
                disabled={creating}
              >
                <UserAvatar avatarUrl={u.avatar_url} displayName={u.display_name} seed={u.id} size="sm" />
                <div>
                  <strong>{u.display_name}</strong>
                  {u.username && <span>@{u.username}</span>}
                </div>
                {newChatMode === 'group' && groupMembers.some((m) => m.id === u.id) && (
                  <span className="new-chat-check">✓</span>
                )}
              </button>
            ))}
            {!searching && userQuery.length >= 2 && searchResults.length === 0 && (
              <p className="new-chat-empty">Пользователи не найдены</p>
            )}
          </div>
          {newChatMode === 'group' && (
            <button
              type="submit"
              className="btn btn-premium new-chat-create-group"
              disabled={creating || !groupTitle.trim() || groupMembers.length === 0}
            >
              {creating ? 'Создание...' : `Создать группу (${groupMembers.length})`}
            </button>
          )}
        </form>
      )}

      <div className="chat-list-items">
        {filtered.length === 0 ? (
          <div className="chat-list-empty">
            <p>Нет чатов</p>
            <p className="chat-list-empty-hint">Нажмите «+», чтобы найти пользователя</p>
          </div>
        ) : (
          filtered.map((chat) => (
            <button
              key={chat.id}
              className={`chat-item ${selectedId === chat.id ? 'active' : ''} ${chat.type === CHAT_TYPE_SAVED ? 'chat-item-saved' : ''} ${pinnedIds.includes(chat.id) ? 'chat-item-pinned' : ''}`}
              onClick={() => onSelect(chat)}
              onContextMenu={(e) => {
                e.preventDefault();
                setPinnedIds(togglePinChat(chat.id));
              }}
            >
              <ChatAvatar chat={chat} />
              <div className="chat-item-content">
                <div className="chat-item-top">
                  <span className="chat-item-title">
                    {pinnedIds.includes(chat.id) && (
                      <Icon name="pin" size={12} className="chat-item-pin-icon" />
                    )}
                    {chatTitle(chat)}
                  </span>
                  {chat.last_message?.created_at && (
                    <time className="chat-item-time">
                      {formatChatListTime(chat.last_message.created_at)}
                    </time>
                  )}
                  {chat.is_trusted_circle && (
                    <span className="trust-badge" title="Доверенный круг">
                      <Icon name="shield" size={12} />
                    </span>
                  )}
                </div>
                <p className={`chat-item-preview ${typingChatIds?.has(chat.id) ? 'chat-item-preview--typing' : ''}`}>
                  {chatSubtitle(chat)}
                </p>
              </div>
              {chat.unread_count > 0 && (
                <span className="chat-item-badge">{chat.unread_count > 99 ? '99+' : chat.unread_count}</span>
              )}
            </button>
          ))
        )}
      </div>
    </div>
  );
}
