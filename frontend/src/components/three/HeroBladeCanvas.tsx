import { Component, Suspense, lazy, useEffect, useState, type ReactNode } from 'react';
import { cn } from '../../lib/utils';
import { MysticBladeStaticSvg } from './MysticBladeStaticSvg';

const HeroBladeScene = lazy(() => import('./HeroBladeScene'));

function checkWebgl(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

class HeroThreeBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: ReactNode; children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

interface HeroBladeCanvasProps {
  className?: string;
}

/**
 * Lazy-loaded cinematic Three.js Hero wrapper with graceful fallbacks for
 * unsupported WebGL, reduced-motion preferences, and low-end hardware.
 */
export function HeroBladeCanvas({ className }: HeroBladeCanvasProps) {
  const [webglFailed, setWebglFailed] = useState(false);
  const [hasWebGL] = useState(() => checkWebgl());
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );
  const isLowCore =
    typeof navigator !== 'undefined' &&
    typeof navigator.hardwareConcurrency === 'number' &&
    navigator.hardwareConcurrency <= 2;

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const fallback = (
    <div className="w-full h-full flex items-center justify-center p-6">
      <MysticBladeStaticSvg className="w-64 h-64 sm:w-72 sm:h-72 drop-shadow-2xl" />
    </div>
  );

  const useStatic = !hasWebGL || webglFailed || reducedMotion || isLowCore;

  return (
    <div className={cn('relative w-full h-full overflow-hidden', className)}>
      {useStatic ? (
        fallback
      ) : (
        <HeroThreeBoundary fallback={fallback}>
          <Suspense fallback={fallback}>
            <HeroBladeScene onWebglError={() => setWebglFailed(true)} />
          </Suspense>
        </HeroThreeBoundary>
      )}
    </div>
  );
}
