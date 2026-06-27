const API_BASE = '/api/v1';

export { AVATAR_OPTIONS, BEETLE_AVATARS, parseBeetleId, isBeetleAvatar } from '@/utils/avatars';

export interface User {
  id: string;
  phone?: string;
  display_name: string;
  username?: string;
  avatar_url?: string;
  verification_level: number;
}

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  expires_in: number;
}

export interface ChatPeer {
  id: string;
  display_name: string;
  username?: string;
  avatar_url?: string;
}

export interface Chat {
  id: string;
  type: number;
  title?: string;
  avatar_url?: string;
  is_trusted_circle: boolean;
  member_count?: number;
  peer?: ChatPeer;
  unread_count: number;
  last_message?: Message;
  created_at: string;
}

export interface ReplyPreview {
  id: string;
  sender_id: string;
  content: string;
}

export interface MessageReaction {
  emoji: string;
  user_id: string;
}

export interface Message {
  id: string;
  chat_id: string;
  sender_id: string;
  sender_name?: string;
  sender_avatar?: string;
  type: number;
  content?: string;
  media_url?: string;
  reply_to?: string;
  reply_preview?: ReplyPreview;
  forwarded_from?: string;
  forwarded_from_chat?: string;
  reactions?: MessageReaction[];
  edited_at?: string;
  deleted_at?: string;
  created_at: string;
}

export const QUICK_REACTIONS = ['👍', '❤️', '🔥', '👏', '😁', '😢'] as const;

export const CHAT_TYPE_SAVED = 3;
export const CHAT_TYPE_GROUP = 1;
export const MSG_TYPE_TEXT = 0;
export const MSG_TYPE_PHOTO = 1;
export const MSG_TYPE_VIDEO = 2;
export const MSG_TYPE_FILE = 3;

export interface WSEvent {
  type: string;
  chat_id: string;
  message_id?: string;
  user_id?: string;
  sender_id?: string;
  preview?: string;
  created_at?: string;
  msg_type?: number;
  for_everyone?: boolean;
}

type WSListener = (event: WSEvent) => void;

export function displayAvatar(entity: { avatar_url?: string; display_name?: string; title?: string }) {
  if (entity.avatar_url?.startsWith('beetle:')) return entity.avatar_url;
  if (entity.avatar_url) return entity.avatar_url;
  const name = entity.display_name || entity.title || '?';
  return name[0].toUpperCase();
}

class ApiClient {
  private token: string | null = localStorage.getItem('access_token');
  private ws: WebSocket | null = null;
  private wsListeners = new Set<WSListener>();
  private wsPingTimer: ReturnType<typeof setInterval> | null = null;
  private wsConnecting = false;

  setToken(token: string) {
    this.token = token;
    localStorage.setItem('access_token', token);
  }

  clearToken() {
    this.token = null;
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    this.disconnectWS();
  }

  hasToken() {
    return !!this.token;
  }

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      ...(options.headers as Record<string, string>),
    };
    const isFormData = options.body instanceof FormData;
    if (!isFormData && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    let res: Response;
    try {
      res = await fetch(`${API_BASE}${path}`, { ...options, headers });
    } catch {
      throw new Error('Нет связи с сервером. Перезапустите npm run dev');
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Ошибка запроса' }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    if (res.status === 204) return undefined as T;
    return res.json();
  }

  async sendCode(phone: string) {
    return this.request<{ success: boolean; dev_code?: string }>('/auth/send-code', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    });
  }

  async verifyCode(phone: string, code: string, deviceName = 'Web') {
    const res = await this.request<{ user: User; tokens: TokenPair; is_new_user: boolean }>(
      '/auth/verify-code',
      { method: 'POST', body: JSON.stringify({ phone, code, device_name: deviceName }) },
    );
    this.setToken(res.tokens.access_token);
    localStorage.setItem('refresh_token', res.tokens.refresh_token);
    return res;
  }

  async getMe() {
    return this.request<User>('/users/me');
  }

  async updateProfile(data: { display_name: string; username?: string | null; avatar_url?: string | null }) {
    return this.request<User>('/users/me', {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  async deleteAccount() {
    return this.request<{ deleted: boolean }>('/users/me', { method: 'DELETE' });
  }

  async searchUsers(query: string) {
    return this.request<{ users: User[] }>(`/users/search?q=${encodeURIComponent(query)}`);
  }

  async getChats() {
    const res = await this.request<{ chats: Chat[] | null }>('/chats');
    return { chats: res.chats ?? [] };
  }

  async createPrivateChat(peerId: string) {
    return this.request<Chat>('/chats/private', {
      method: 'POST',
      body: JSON.stringify({ peer_id: peerId }),
    });
  }

  async createGroupChat(title: string, memberIds: string[]) {
    return this.request<Chat>('/chats/group', {
      method: 'POST',
      body: JSON.stringify({ title, member_ids: memberIds }),
    });
  }

  async updateChat(chatId: string, title: string) {
    return this.request<Chat>(`/chats/${chatId}`, {
      method: 'PATCH',
      body: JSON.stringify({ title }),
    });
  }

  async uploadFile(file: File) {
    const form = new FormData();
    form.append('file', file);
    return this.request<{ url: string; message_type: number; filename: string; size: number }>(
      '/media/upload',
      { method: 'POST', body: form },
    );
  }

  async getMessages(chatId: string, options?: { limit?: number; before?: string }) {
    const params = new URLSearchParams();
    if (options?.limit) params.set('limit', String(options.limit));
    if (options?.before) params.set('before', options.before);
    const qs = params.toString();
    const res = await this.request<{ messages: Message[] | null }>(
      `/chats/${chatId}/messages${qs ? `?${qs}` : ''}`,
    );
    return { messages: res.messages ?? [] };
  }

  async getMessage(chatId: string, messageId: string) {
    return this.request<Message>(`/chats/${chatId}/messages/${messageId}`);
  }

  async markChatRead(chatId: string) {
    return this.request<{ ok: boolean }>(`/chats/${chatId}/read`, { method: 'POST' });
  }

  async clearChatHistory(chatId: string) {
    return this.request<{ ok: boolean }>(`/chats/${chatId}/messages`, { method: 'DELETE' });
  }

  async sendMessage(
    chatId: string,
    content: string,
    options?: { replyTo?: string; type?: number; mediaUrl?: string },
  ) {
    return this.request<Message>(`/chats/${chatId}/messages`, {
      method: 'POST',
      body: JSON.stringify({
        type: options?.type ?? MSG_TYPE_TEXT,
        content,
        reply_to: options?.replyTo || undefined,
        media_url: options?.mediaUrl || undefined,
      }),
    });
  }

  async editMessage(chatId: string, messageId: string, content: string) {
    return this.request<Message>(`/chats/${chatId}/messages/${messageId}`, {
      method: 'PATCH',
      body: JSON.stringify({ content }),
    });
  }

  async deleteMessage(chatId: string, messageId: string, forEveryone = true) {
    return this.request<{ ok: boolean }>(`/chats/${chatId}/messages/${messageId}`, {
      method: 'DELETE',
      body: JSON.stringify({ for_everyone: forEveryone }),
    });
  }

  async forwardMessage(chatId: string, messageId: string, targetChatId: string) {
    return this.request<Message>(`/chats/${chatId}/messages/${messageId}/forward`, {
      method: 'POST',
      body: JSON.stringify({ target_chat_id: targetChatId }),
    });
  }

  async toggleReaction(chatId: string, messageId: string, emoji: string) {
    return this.request<Message>(`/chats/${chatId}/messages/${messageId}/reactions`, {
      method: 'POST',
      body: JSON.stringify({ emoji }),
    });
  }

  async setTyping(chatId: string) {
    return this.request<{ ok: boolean }>(`/chats/${chatId}/typing`, { method: 'POST' });
  }

  subscribeWS(listener: WSListener): () => void {
    this.wsListeners.add(listener);
    this.ensureWS();
    return () => {
      this.wsListeners.delete(listener);
      if (this.wsListeners.size === 0) {
        this.disconnectWS();
      }
    };
  }

  private ensureWS() {
    if (!this.token || this.wsConnecting || this.ws?.readyState === WebSocket.OPEN) return;
    if (this.ws?.readyState === WebSocket.CONNECTING) return;

    this.wsConnecting = true;
    const ws = new WebSocket(
      `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?token=${this.token}`,
    );
    this.ws = ws;

    ws.onopen = () => {
      this.wsConnecting = false;
      if (this.wsPingTimer) clearInterval(this.wsPingTimer);
      this.wsPingTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 30000);
    };

    ws.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data) as WSEvent;
        if (data.type === 'pong') return;
        for (const listener of this.wsListeners) {
          listener(data);
        }
      } catch {
        /* ignore */
      }
    };

    ws.onclose = () => {
      this.wsConnecting = false;
      if (this.wsPingTimer) {
        clearInterval(this.wsPingTimer);
        this.wsPingTimer = null;
      }
      if (this.ws === ws) {
        this.ws = null;
      }
      if (this.wsListeners.size > 0 && this.token) {
        setTimeout(() => this.ensureWS(), 2000);
      }
    };

    ws.onerror = () => {
      ws.close();
    };
  }

  private disconnectWS() {
    if (this.wsPingTimer) {
      clearInterval(this.wsPingTimer);
      this.wsPingTimer = null;
    }
    this.ws?.close();
    this.ws = null;
    this.wsConnecting = false;
  }

  /** @deprecated use subscribeWS */
  connectWS(onMessage: (data: unknown) => void): WebSocket | null {
    const unsub = this.subscribeWS((event) => onMessage(event));
    return {
      close: unsub,
    } as unknown as WebSocket;
  }
}

export const api = new ApiClient();
