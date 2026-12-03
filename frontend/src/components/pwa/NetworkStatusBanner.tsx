import { WifiOff } from 'lucide-react';
import { usePwaStore } from '../../stores/pwaStore';

export function NetworkStatusBanner() {
  const isOnline = usePwaStore((s) => s.isOnline);
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-amber-950/90 border-b border-amber-700/60 text-amber-200 px-4 py-2 text-xs flex items-center justify-center gap-2 shrink-0"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-400" />
      <span>You are offline. Private workspace actions require an active connection.</span>
    </div>
  );
}
