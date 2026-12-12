import { cn } from '../../lib/utils';

interface MysticBladeStaticSvgProps {
  className?: string;
}

/**
 * Static image rendering of the DevOS Mystic Hooded Blade Emblem (`/logo.png`).
 * Preserves the export symbol while ensuring identical branding everywhere,
 * during WebGL load, on mobile low-power devices, and under reduced-motion.
 */
export function MysticBladeStaticSvg({ className }: MysticBladeStaticSvgProps) {
  return (
    <img
      src="/logo.png"
      alt="DevOS Mystic Hooded Blade Emblem"
      draggable={false}
      className={cn('w-full h-full object-contain select-none rounded-lg', className)}
    />
  );
}
