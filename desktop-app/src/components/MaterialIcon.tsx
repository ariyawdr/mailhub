import type { CSSProperties } from 'react';

interface MaterialIconProps {
  name: string;
  size?: number;
  filled?: boolean;
  flipInRtl?: boolean;
  className?: string;
  style?: CSSProperties;
}

/**
 * Local Google Material Symbols Rounded icon component.
 * Uses locally bundled `@fontsource/material-symbols-rounded` `.woff2` — zero CDN requests.
 */
export function MaterialIcon({
  name,
  size = 18,
  filled = false,
  flipInRtl = false,
  className = '',
  style,
}: MaterialIconProps) {
  return (
    <span
      className={`gp-material-icon ${flipInRtl ? 'gp-rtl-flip' : ''} ${className}`}
      aria-hidden="true"
      style={{
        fontSize: `${size}px`,
        width: `${size}px`,
        height: `${size}px`,
        fontVariationSettings: `'FILL' ${filled ? 1 : 0}, 'wght' 400, 'GRAD' 0, 'opsz' ${Math.min(48, Math.max(20, size))}`,
        ...style,
      }}
    >
      {name}
    </span>
  );
}
