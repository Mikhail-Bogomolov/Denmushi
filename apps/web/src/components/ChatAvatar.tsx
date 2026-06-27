import { BeetleIcon } from '@/components/BeetleIcon';
import { UserAvatar } from '@/components/UserAvatar';
import { Chat, CHAT_TYPE_SAVED } from '@/api/client';
import { beetleVariantFromId, parseBeetleId } from '@/utils/avatars';
import './ChatAvatar.css';

type Size = 'sm' | 'md';

interface Props {
  chat: Chat;
  size?: Size;
}

export function ChatAvatar({ chat, size = 'sm' }: Props) {
  const px = size === 'sm' ? 28 : 40;

  if (chat.type === CHAT_TYPE_SAVED) {
    return (
      <div className={`chat-avatar chat-avatar--saved chat-avatar--${size}`}>
        <BeetleIcon variant="gold" size={px} pulse />
        <span className="chat-avatar-star" aria-hidden>★</span>
      </div>
    );
  }

  const beetle = parseBeetleId(chat.avatar_url);
  if (beetle) {
    return (
      <div className={`chat-avatar chat-avatar--beetle chat-avatar--${size}`}>
        <BeetleIcon variant={beetle} size={px} />
      </div>
    );
  }

  if (chat.type === 1) {
    return (
      <div className={`chat-avatar chat-avatar--group chat-avatar--${size}`}>
        <BeetleIcon variant="emerald" size={px - 6} className="chat-avatar-mini chat-avatar-mini--1" />
        <BeetleIcon variant="ruby" size={px - 8} className="chat-avatar-mini chat-avatar-mini--2" />
      </div>
    );
  }

  if (chat.peer) {
    return (
      <UserAvatar
        avatarUrl={chat.peer.avatar_url}
        displayName={chat.peer.display_name}
        seed={chat.peer.id}
        size={size === 'sm' ? 'sm' : 'md'}
      />
    );
  }

  const variant = beetleVariantFromId(chat.id);
  return (
    <div className={`chat-avatar chat-avatar--beetle chat-avatar--${size}`}>
      <BeetleIcon variant={variant} size={px} />
    </div>
  );
}
