import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/store/auth';
import { Onboarding } from '@/pages/Onboarding';
import { ChatList } from '@/pages/ChatList';
import { ChatWindow } from '@/pages/ChatWindow';
import { TrustDashboard } from '@/pages/TrustDashboard';
import { Settings } from '@/pages/Settings';
import { BeetleLogo } from '@/components/BeetleIcon';
import { api, Chat, Message, WSEvent } from '@/api/client';
import { meshService } from '@/mesh';
import { meshEnvelopeToMessage } from '@/mesh/utils';

type Page = 'chats' | 'trust' | 'settings';

function MainApp() {
  const { user } = useAuth();
  const [chats, setChats] = useState<Chat[]>([]);
  const [selectedChat, setSelectedChat] = useState<Chat | null>(null);
  const [page, setPage] = useState<Page>('chats');
  const [typingChats, setTypingChats] = useState<Set<string>>(new Set());

  const loadChats = useCallback(() => {
    api.getChats().then((res) => setChats(res.chats)).catch(() => setChats([]));
  }, []);

  useEffect(() => {
    loadChats();
  }, [loadChats]);

  const patchChat = useCallback((chatId: string, patch: Partial<Chat>) => {
    setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, ...patch } : c)));
    setSelectedChat((prev) => (prev?.id === chatId ? { ...prev, ...patch } : prev));
  }, []);

  const bumpChat = useCallback((chatId: string, lastMessage: Message, incrementUnread: boolean) => {
    setChats((prev) => {
      const idx = prev.findIndex((c) => c.id === chatId);
      if (idx < 0) {
        loadChats();
        return prev;
      }
      const chat = prev[idx];
      const unread = incrementUnread ? (chat.unread_count || 0) + 1 : chat.unread_count;
      const updated = { ...chat, last_message: lastMessage, unread_count: unread };
      const rest = prev.filter((c) => c.id !== chatId);
      return [updated, ...rest];
    });
    setSelectedChat((prev) => {
      if (prev?.id !== chatId) return prev;
      return { ...prev, last_message: lastMessage, unread_count: 0 };
    });
  }, [loadChats]);

  const patchLastMessage = useCallback((chatId: string, messageId: string, lastMessage: Message) => {
    setChats((prev) =>
      prev.map((c) =>
        c.id === chatId && c.last_message?.id === messageId
          ? { ...c, last_message: lastMessage }
          : c,
      ),
    );
    setSelectedChat((prev) =>
      prev?.id === chatId && prev.last_message?.id === messageId
        ? { ...prev, last_message: lastMessage }
        : prev,
    );
  }, []);

  useEffect(() => {
    return meshService.onMessage((env) => {
      const lastMessage = meshEnvelopeToMessage(env);
      const fromPeer = env.sender_id !== user?.id;
      const isOpen = selectedChat?.id === env.chat_id;
      bumpChat(env.chat_id, lastMessage, fromPeer && !isOpen);
    });
  }, [user?.id, selectedChat?.id, bumpChat]);

  useEffect(() => {
    const unsub = api.subscribeWS((event: WSEvent) => {
      if (event.type === 'typing' && event.user_id && event.user_id !== user?.id) {
        setTypingChats((prev) => {
          const next = new Set(prev);
          next.add(event.chat_id);
          return next;
        });
        setTimeout(() => {
          setTypingChats((prev) => {
            const next = new Set(prev);
            next.delete(event.chat_id);
            return next;
          });
        }, 3000);
        return;
      }

      if (event.type === 'chat_cleared') {
        patchChat(event.chat_id, { last_message: undefined, unread_count: 0 });
        return;
      }

      if (event.type === 'new_message') {
        const lastMessage: Message = {
          id: event.message_id || '',
          chat_id: event.chat_id,
          sender_id: event.sender_id || '',
          type: event.msg_type ?? 0,
          content: event.preview ?? '',
          created_at: event.created_at || new Date().toISOString(),
        };
        const fromPeer = event.sender_id !== user?.id;
        const isOpen = selectedChat?.id === event.chat_id;
        bumpChat(event.chat_id, lastMessage, fromPeer && !isOpen);
        return;
      }

      if (event.type === 'message_updated') {
        if (!event.message_id) return;
        const lastMessage: Message = {
          id: event.message_id,
          chat_id: event.chat_id,
          sender_id: event.sender_id || '',
          type: event.msg_type ?? 0,
          content: event.preview ?? '',
          created_at: event.created_at || new Date().toISOString(),
        };
        patchLastMessage(event.chat_id, event.message_id, lastMessage);
      }
    });
    return unsub;
  }, [user?.id, selectedChat?.id, bumpChat, patchChat, patchLastMessage]);

  const handleSelectChat = useCallback((chat: Chat) => {
    setSelectedChat({ ...chat, unread_count: 0 });
    setChats((prev) => prev.map((c) => (c.id === chat.id ? { ...c, unread_count: 0 } : c)));
  }, []);

  const handleTyping = useCallback((chatId: string, isTyping: boolean) => {
    setTypingChats((prev) => {
      const next = new Set(prev);
      if (isTyping) next.add(chatId);
      else next.delete(chatId);
      return next;
    });
  }, []);

  const handleChatUpdate = useCallback((updated: Chat) => {
    setSelectedChat(updated);
    setChats((prev) => prev.map((c) => (c.id === updated.id ? { ...c, ...updated } : c)));
  }, []);

  const handleChatCreated = useCallback((chat: Chat) => {
    setChats((prev) => [chat, ...prev.filter((c) => c.id !== chat.id)]);
    setSelectedChat(chat);
  }, []);

  const handleMessagesLoaded = useCallback((chatId: string) => {
    patchChat(chatId, { unread_count: 0 });
  }, [patchChat]);

  if (page === 'trust') {
    return (
      <div className="app">
        <TrustDashboard onBack={() => setPage('chats')} />
      </div>
    );
  }

  if (page === 'settings') {
    return (
      <div className="app">
        <Settings onBack={() => setPage('chats')} onOpenTrust={() => setPage('trust')} />
      </div>
    );
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <ChatList
          chats={chats}
          onReload={loadChats}
          selectedId={selectedChat?.id ?? null}
          onSelect={handleSelectChat}
          onNavigate={(p) => setPage(p as Page)}
          onGoHome={() => setSelectedChat(null)}
          onChatCreated={handleChatCreated}
          typingChatIds={typingChats}
        />
      </aside>
      <main className="main">
        <ChatWindow
          chat={selectedChat}
          onTypingChange={handleTyping}
          onChatUpdate={handleChatUpdate}
          onMessagesLoaded={handleMessagesLoaded}
        />
      </main>
    </div>
  );
}

export default function App() {
  const { isAuthenticated, isLoading, profileSetupPending } = useAuth();

  if (isLoading) {
    return (
      <div className="app-loading">
        <BeetleLogo size={64} />
        <p>Загрузка...</p>
      </div>
    );
  }

  if (!isAuthenticated || profileSetupPending) {
    return <Onboarding profileOnly={profileSetupPending} />;
  }

  return <MainApp />;
}
