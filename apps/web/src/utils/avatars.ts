export type BeetleVariant =
  | 'classic'
  | 'gold'
  | 'emerald'
  | 'cyber'
  | 'scarab'
  | 'stag'
  | 'firefly'
  | 'ruby'
  | 'shadow'
  | 'snow';

export const BEETLE_AVATARS: { id: string; variant: BeetleVariant; label: string }[] = [
  { id: 'beetle:classic', variant: 'classic', label: 'Классический' },
  { id: 'beetle:gold', variant: 'gold', label: 'Золотой' },
  { id: 'beetle:emerald', variant: 'emerald', label: 'Изумрудный' },
  { id: 'beetle:scarab', variant: 'scarab', label: 'Скарабей' },
  { id: 'beetle:stag', variant: 'stag', label: 'Жук-олень' },
  { id: 'beetle:cyber', variant: 'cyber', label: 'Киберпанк' },
  { id: 'beetle:firefly', variant: 'firefly', label: 'Светлячок' },
  { id: 'beetle:ruby', variant: 'ruby', label: 'Рубиновый' },
  { id: 'beetle:shadow', variant: 'shadow', label: 'Теневой' },
  { id: 'beetle:snow', variant: 'snow', label: 'Снежный' },
];

export const AVATAR_OPTIONS = BEETLE_AVATARS.map((a) => a.id);

const CHAT_VARIANTS: BeetleVariant[] = ['classic', 'emerald', 'ruby', 'shadow', 'stag', 'cyber'];

export function parseBeetleId(avatarUrl?: string): BeetleVariant | null {
  if (!avatarUrl?.startsWith('beetle:')) return null;
  const v = avatarUrl.slice(7) as BeetleVariant;
  return BEETLE_AVATARS.some((a) => a.variant === v) ? v : null;
}

export function beetleVariantFromId(id: string): BeetleVariant {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return CHAT_VARIANTS[Math.abs(hash) % CHAT_VARIANTS.length];
}

export function isBeetleAvatar(avatarUrl?: string): boolean {
  return !!parseBeetleId(avatarUrl);
}
