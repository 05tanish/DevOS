import { RefreshCw } from 'lucide-react';
import { usePwaStore } from '../../stores/pwaStore';
import { applySwUpdate } from '../../lib/pwa';
import { Button } from '../ui/button';

export function SwUpdateBanner() {
  const updateAvailable = usePwaStore((s) => s.updateAvailable);
  if (!updateAvailable) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-primary/15 border-b border-primary/30 text-foreground px-4 py-2 text-xs flex items-center justify-between gap-3 shrink-0"
    >
      <span>A new version of DevOS is ready.</span>
      <Button
        type="button"
        size="sm"
        onClick={applySwUpdate}
        className="h-7 px-3 text-xs gap-1.5"
      >
        <RefreshCw className="w-3 h-3" />
        Update now
      </Button>
    </div>
  );
}
