import { cn } from '../../lib/utils';

interface DevosLogoProps {
  className?: string;
  imgClassName?: string;
  alt?: string;
  framed?: boolean;
}

/**
 * Canonical DevOS Mystic Hooded Blade Emblem logo backed by `/logo.png`.
 */
export function DevosLogo({
  className,
  imgClassName,
  alt = 'DevOS Emblem',
  framed = true,
}: DevosLogoProps) {
  return (
    <div
      className={cn(
        'inline-flex items-center justify-center shrink-0 overflow-hidden select-none',
        framed && 'bg-black border border-white/10',
        className
      )}
    >
      <img
        src="/logo.png"
        alt={alt}
        draggable={false}
        className={cn('w-full h-full object-contain', imgClassName)}
      />
    </div>
  );
}
