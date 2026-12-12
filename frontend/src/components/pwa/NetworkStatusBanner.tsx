import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { WifiOff, Wifi } from 'lucide-react';
import { usePwaStore } from '../../stores/pwaStore';

export function NetworkStatusBanner() {
  const isOnline = usePwaStore((s) => s.isOnline);
  const [justRestored, setJustRestored] = useState(false);

  useEffect(() => {
    let timer: number | undefined;

    const onOnline = () => {
      setJustRestored(true);
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => setJustRestored(false), 3000);
    };

    const onOffline = () => {
      if (timer) window.clearTimeout(timer);
      setJustRestored(false);
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  return (
    <AnimatePresence>
      {!isOnline ? (
        <motion.div
          key="offline"
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2 }}
          className="bg-amber-950/90 border-b border-amber-700/60 text-amber-200 px-4 py-2 text-xs flex items-center justify-center gap-2 shrink-0"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-400" />
          <span>You are offline. Private workspace actions require an active connection.</span>
        </motion.div>
      ) : justRestored ? (
        <motion.div
          key="restored"
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2 }}
          className="bg-emerald-950/90 border-b border-emerald-700/60 text-emerald-200 px-4 py-1.5 text-xs flex items-center justify-center gap-2 shrink-0"
        >
          <Wifi className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
          <span>Connection restored.</span>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
