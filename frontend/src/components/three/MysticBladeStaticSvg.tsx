import { cn } from '../../lib/utils';

interface MysticBladeStaticSvgProps {
  className?: string;
}

/**
 * Lightweight 2D SVG rendering of the DevOS Mystic Hooded Blade Emblem.
 * Used as an instant placeholder while the 3D chunk loads and as a zero-GPU
 * fallback for reduced-motion, non-WebGL, or mobile low-power contexts.
 */
export function MysticBladeStaticSvg({ className }: MysticBladeStaticSvgProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn('w-full h-full select-none', className)}
    >
      <defs>
        <linearGradient id="devos-blade-steel" x1="32" y1="14" x2="32" y2="57" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E2E8F0" />
          <stop offset="55%" stopColor="#94A3B8" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
        <linearGradient id="devos-hood-shell" x1="32" y1="6" x2="32" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2E323D" />
          <stop offset="100%" stopColor="#141519" />
        </linearGradient>
      </defs>

      {/* Subtle architectural backing arc */}
      <circle cx="32" cy="32" r="27" stroke="#2563EB" strokeOpacity="0.24" strokeWidth="1" />

      {/* Sculpted Hood Outer Silhouette */}
      <path
        d="M32 6L49 20L53 43L42 50L38 41L41 25L32 16L23 25L26 41L22 50L11 43L15 20L32 6Z"
        fill="url(#devos-hood-shell)"
        stroke="#475569"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />

      {/* Deep Hood Interior Cavity */}
      <path
        d="M32 15L41 25L38 42L32 45L26 42L23 25L32 15Z"
        fill="#0B0C0F"
      />

      {/* Crossguard Collar */}
      <path
        d="M23 24.5L32 27.5L41 24.5L38.5 22L32 24L25.5 22L23 24.5Z"
        fill="#2563EB"
        fillOpacity="0.75"
      />

      {/* Central Faceted Blade */}
      <path
        d="M32 13L36.2 24.5L34.2 50.5L32 58L29.8 50.5L27.8 24.5L32 13Z"
        fill="url(#devos-blade-steel)"
      />

      {/* Blade Center Ridge Highlight */}
      <path d="M32 14V57" stroke="#F8FAFC" strokeOpacity="0.75" strokeWidth="0.9" />
    </svg>
  );
}
