import { Chat, CHAT_TYPE_SAVED } from '@/api/client';

export const CHAT_TYPE_PRIVATE = 0;
export const CHAT_TYPE_GROUP = 1;

export function getChatDisplayTitle(chat: Chat): string {
  if (chat.type === CHAT_TYPE_SAVED) return 'Избранное';
  if (chat.title?.trim()) return chat.title.trim();
  if (chat.type === CHAT_TYPE_GROUP) return 'Группа';
  if (chat.peer?.display_name) return chat.peer.display_name;
  return 'Личный чат';
}

export function getChatDefaultTitle(chat: Chat): string {
  if (chat.type === CHAT_TYPE_SAVED) return 'Избранное';
  if (chat.type === CHAT_TYPE_GROUP) return chat.title || 'Группа';
  return chat.peer?.display_name || 'Личный чат';
}
