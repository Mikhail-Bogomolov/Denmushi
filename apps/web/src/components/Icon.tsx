import type { ReactNode } from 'react';
import './Icon.css';

export type IconName =
  | 'plus'
  | 'shield'
  | 'phone'
  | 'video'
  | 'search'
  | 'more-vertical'
  | 'paperclip'
  | 'send'
  | 'check'
  | 'x'
  | 'pin'
  | 'bluetooth';

interface Props {
  name: IconName;
  size?: number;
  className?: string;
  strokeWidth?: number;
}

const ICONS: Record<IconName, ReactNode> = {
  plus: (
    <>
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </>
  ),
  shield: (
    <path d="M12 3 4 6.5V12c0 4.2 3.2 7.9 8 9 4.8-1.1 8-4.8 8-9V6.5L12 3z" />
  ),
  phone: (
    <path d="M6.5 4.8c.4-1 1.5-1.4 2.4-.9l1.8 1c.8.5 1.1 1.5.7 2.3l-.7 1.5c.9 1.8 2.4 3.3 4.2 4.2l1.5-.7c.8-.4 1.8-.1 2.3.7l1 1.8c.5.9.1 2-.9 2.4-1.2.5-2.5.7-3.8.5-3.5-.6-6.6-3.7-7.2-7.2-.2-1.3 0-2.6.5-3.8z" />
  ),
  video: (
    <>
      <rect x="3" y="7" width="13" height="10" rx="2" />
      <path d="M16 10.5 21 7.5v9l-5-3V10.5z" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <line x1="16" y1="16" x2="20" y2="20" />
    </>
  ),
  'more-vertical': (
    <>
      <circle cx="12" cy="6" r="1.25" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.25" fill="currentColor" stroke="none" />
      <circle cx="12" cy="18" r="1.25" fill="currentColor" stroke="none" />
    </>
  ),
  paperclip: (
    <path d="M8.5 14.5 14.5 8.5a3 3 0 0 1 4.2 4.2l-7.2 7.2a4.5 4.5 0 0 1-6.4-6.4l7.8-7.8" />
  ),
  send: (
    <>
      <path d="M22 2 11 13" />
      <path d="M22 2 15 22 11 13 2 9 22 2z" />
    </>
  ),
  check: (
    <path d="M5 12.5 9.5 17 19 7" />
  ),
  x: (
    <>
      <line x1="6" y1="6" x2="18" y2="18" />
      <line x1="18" y1="6" x2="6" y2="18" />
    </>
  ),
  pin: (
    <>
      <line x1="12" y1="17" x2="12" y2="22" />
      <path d="M5 10.5 12 3l7 7.5c.8.8.8 2.1 0 2.9l-2.2 2.2H7.2L5 10.5z" />
    </>
  ),
  bluetooth: (
    <>
      <path d="M7 7l10 10-5 5V2l5 5L7 17" />
    </>
  ),
};

export function Icon({ name, size = 20, className = '', strokeWidth = 1.75 }: Props) {
  const filled = name === 'more-vertical';
  return (
    <svg
      className={`ui-icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={filled ? 'none' : 'currentColor'}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {ICONS[name]}
    </svg>
  );
}
