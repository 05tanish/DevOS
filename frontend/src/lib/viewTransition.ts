import type { NavigateFunction, NavigateOptions, To } from 'react-router-dom';

type DocumentWithTransition = Document & {
  startViewTransition?: (updateCallback: () => void | Promise<void>) => {
    finished: Promise<void>;
  };
};

/**
 * Navigates using the browser View Transitions API when supported and the user
 * has not requested reduced motion, falling back to immediate navigation.
 */
export function navigateWithTransition(
  navigate: NavigateFunction,
  to: To,
  options?: NavigateOptions
): void {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const doc = typeof document !== 'undefined' ? (document as DocumentWithTransition) : null;

  if (!prefersReduced && doc && typeof doc.startViewTransition === 'function') {
    doc.startViewTransition(() => {
      navigate(to, options);
    });
    return;
  }

  navigate(to, options);
}
