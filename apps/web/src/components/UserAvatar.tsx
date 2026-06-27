import { BeetleIcon } from '@/components/BeetleIcon';
import { beetleVariantFromId, parseBeetleId } from '@/utils/avatars';
import './UserAvatar.css';

type Size = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZES: Record<Size, number> = { xs: 24, sm: 36, md: 48, lg: 64, xl: 80 };

interface Props {
  avatarUrl?: string;
  displayName?: string;
  size?: Size;
  seed?: string;
  className?: string;
}

export function UserAvatar({ avatarUrl, displayName, size = 'sm', seed, className = '' }: Props) {
  const px = SIZES[size];
  const beetle = parseBeetleId(avatarUrl);

  if (beetle) {
    return (
      <div className={`user-avatar user-avatar--beetle user-avatar--${size} ${className}`}>
        <BeetleIcon variant={beetle} size={px - 8} />
      </div>
    );
  }

  if (avatarUrl && avatarUrl.length <= 4) {
    return (
      <div className={`user-avatar user-avatar--emoji user-avatar--${size} ${className}`}>
        {avatarUrl}
      </div>
    );
  }

  const letter = (displayName || '?')[0].toUpperCase();
  const fallbackVariant = beetleVariantFromId(seed || displayName || 'user');

  return (
    <div className={`user-avatar user-avatar--beetle user-avatar--${size} ${className}`}>
      <BeetleIcon variant={fallbackVariant} size={px - 8} />
      <span className="user-avatar-letter" aria-hidden>{letter}</span>
    </div>
  );
}
