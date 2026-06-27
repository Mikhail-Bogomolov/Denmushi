import { ReactNode, useLayoutEffect, useRef, useState } from 'react';
import './Tooltip.css';

type Placement = 'top' | 'bottom';
type Align = 'start' | 'center' | 'end';

interface Props {
  label: string;
  children: ReactNode;
  placement?: Placement;
  align?: Align;
}

export function Tooltip({ label, children, placement = 'top', align = 'center' }: Props) {
  const wrapRef = useRef<HTMLSpanElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const [offsetX, setOffsetX] = useState(0);
  const [visible, setVisible] = useState(false);

  const clampPosition = () => {
    const wrap = wrapRef.current;
    const tip = labelRef.current;
    if (!wrap || !tip) return;

    const tipRect = tip.getBoundingClientRect();
    const margin = 8;
    let shift = 0;

    if (tipRect.left < margin) {
      shift = margin - tipRect.left;
    } else if (tipRect.right > window.innerWidth - margin) {
      shift = window.innerWidth - margin - tipRect.right;
    }

    setOffsetX(shift);
  };

  useLayoutEffect(() => {
    if (!visible) {
      setOffsetX(0);
      return;
    }
    clampPosition();
  }, [visible, label, placement, align]);

  const placementClass = `tooltip-label--${placement}`;
  const alignClass = `tooltip-label--align-${align}`;

  return (
    <span
      ref={wrapRef}
      className="tooltip-wrap"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      <span
        ref={labelRef}
        className={`tooltip-label ${placementClass} ${alignClass} ${visible ? 'tooltip-label--visible' : ''}`}
        style={{ '--tooltip-shift-x': `${offsetX}px` } as React.CSSProperties}
        role="tooltip"
      >
        {label}
      </span>
    </span>
  );
}
