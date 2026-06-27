const KEY = 'denmushi_pinned_chats';

export function getPinnedChatIds(): string[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function isChatPinned(chatId: string): boolean {
  return getPinnedChatIds().includes(chatId);
}

export function togglePinChat(chatId: string): string[] {
  const pinned = getPinnedChatIds();
  const next = pinned.includes(chatId)
    ? pinned.filter((id) => id !== chatId)
    : [chatId, ...pinned];
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}
