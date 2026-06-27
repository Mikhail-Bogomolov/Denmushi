import type { BeetleVariant } from '@/utils/avatars';
import './BeetleIcon.css';

interface Props {
  variant?: BeetleVariant;
  size?: number;
  className?: string;
  pulse?: boolean;
}

const PALETTES: Record<BeetleVariant, { body: string; wing: string; accent: string; glow?: string }> = {
  classic: { body: '#E6EDF3', wing: '#8B949E', accent: '#003087' },
  gold: { body: '#FFD700', wing: '#FFA500', accent: '#B8860B', glow: 'rgba(255, 215, 0, 0.5)' },
  emerald: { body: '#00A651', wing: '#33b874', accent: '#006633' },
  cyber: { body: '#00D4FF', wing: '#7B2FFF', accent: '#FF00AA', glow: 'rgba(0, 212, 255, 0.45)' },
  scarab: { body: '#20B2AA', wing: '#FFD700', accent: '#0D4D4D', glow: 'rgba(32, 178, 170, 0.4)' },
  stag: { body: '#8B4513', wing: '#A0522D', accent: '#D2691E' },
  firefly: { body: '#ADFF2F', wing: '#7CFC00', accent: '#228B22', glow: 'rgba(173, 255, 47, 0.55)' },
  ruby: { body: '#E0115F', wing: '#FF6B8A', accent: '#8B0000' },
  shadow: { body: '#4A5568', wing: '#2D3748', accent: '#1A202C' },
  snow: { body: '#F0F8FF', wing: '#B0C4DE', accent: '#708090' },
};

export function BeetleIcon({ variant = 'classic', size = 32, className = '', pulse = false }: Props) {
  const c = PALETTES[variant];
  return (
    <svg
      className={`beetle-icon ${pulse ? 'beetle-icon--pulse' : ''} ${className}`}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden
    >
      {c.glow && (
        <circle cx="16" cy="17" r="13" fill={c.glow} className="beetle-glow" />
      )}
      {/* ноги */}
      <path d="M8 20 L4 24 M8 17 L3 18 M8 14 L4 12 M24 20 L28 24 M24 17 L29 18 M24 14 L28 12" stroke={c.accent} strokeWidth="1.2" strokeLinecap="round" opacity="0.7" />
      {/* тело */}
      <ellipse cx="16" cy="18" rx="9" ry="7" fill={c.body} />
      <ellipse cx="16" cy="18" rx="9" ry="7" stroke={c.accent} strokeWidth="0.8" opacity="0.5" />
      {/* крылья */}
      <path d="M16 11 Q10 14 10 20 Q16 17 16 11" fill={c.wing} opacity="0.85" />
      <path d="M16 11 Q22 14 22 20 Q16 17 16 11" fill={c.wing} opacity="0.7" />
      <line x1="16" y1="11" x2="16" y2="24" stroke={c.accent} strokeWidth="0.6" opacity="0.4" />
      {/* голова */}
      <circle cx="16" cy="10" r="4" fill={c.body} stroke={c.accent} strokeWidth="0.8" />
      {/* усики */}
      <path d="M13 8 Q11 4 9 3 M19 8 Q21 4 23 3" stroke={c.accent} strokeWidth="1" strokeLinecap="round" />
      {variant === 'stag' && (
        <>
          <path d="M12 9 L8 5 M12 9 L6 7" stroke={c.accent} strokeWidth="1.2" strokeLinecap="round" />
          <path d="M20 9 L24 5 M20 9 L26 7" stroke={c.accent} strokeWidth="1.2" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

export function BeetleLogo({ size = 36 }: { size?: number }) {
  return (
    <div className="beetle-logo" style={{ width: size, height: size }}>
      <img
        src="/beetle-logo.png"
        alt=""
        width={size}
        height={size}
        className="beetle-logo-img"
        draggable={false}
      />
    </div>
  );
}
