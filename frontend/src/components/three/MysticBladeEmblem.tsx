import { Component, Suspense, lazy, useEffect, useState, type ReactNode } from 'react';
import { cn } from '../../lib/utils';
import { MysticBladeStaticSvg } from './MysticBladeStaticSvg';

const MysticBladeEmblem3D = lazy(() => import('./MysticBladeEmblem3D'));

function detectWebGLSupport(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

class ThreeErrorBoundary extends Component<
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
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

interface MysticBladeEmblemProps {
  className?: string;
  interactive?: boolean;
  disableOnMobile?: boolean;
}

/**
 * Renders the DevOS Mystic Hooded Blade Emblem in WebGL 3D when supported,
 * seamlessly falling back to the matching lightweight 2D SVG emblem on
 * reduced-motion preferences, unsupported WebGL, low-core devices, or while lazy-loading.
 */
export function MysticBladeEmblem({
  className,
  interactive = true,
  disableOnMobile = true,
}: MysticBladeEmblemProps) {
  const [webglFailed, setWebglFailed] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(max-width: 767px)').matches
      : false
  );
  const [hasWebGL] = useState(() => detectWebGLSupport());
  const isLowCoreDevice =
    typeof navigator !== 'undefined' &&
    typeof navigator.hardwareConcurrency === 'number' &&
    navigator.hardwareConcurrency <= 2;

  useEffect(() => {
    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mobileMq = window.matchMedia('(max-width: 767px)');

    const onMotionChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    const onMobileChange = (e: MediaQueryListEvent) => setIsMobileViewport(e.matches);

    motionMq.addEventListener('change', onMotionChange);
    mobileMq.addEventListener('change', onMobileChange);
    return () => {
      motionMq.removeEventListener('change', onMotionChange);
      mobileMq.removeEventListener('change', onMobileChange);
    };
  }, []);

  const shouldUseStatic =
    !hasWebGL ||
    webglFailed ||
    prefersReducedMotion ||
    isLowCoreDevice ||
    (disableOnMobile && isMobileViewport);

  const staticFallback = <MysticBladeStaticSvg />;

  return (
    <div
      className={cn('relative inline-flex items-center justify-center shrink-0 overflow-hidden', className)}
      aria-hidden="true"
    >
      {shouldUseStatic ? (
        staticFallback
      ) : (
        <ThreeErrorBoundary fallback={staticFallback}>
          <Suspense fallback={staticFallback}>
            <MysticBladeEmblem3D
              interactive={interactive}
              onWebglError={() => setWebglFailed(true)}
            />
          </Suspense>
        </ThreeErrorBoundary>
      )}
    </div>
  );
}
