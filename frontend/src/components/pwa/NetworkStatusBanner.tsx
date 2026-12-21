import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { WifiOff, Wifi } from 'lucide-react';
import { usePwaStore } from '../../stores/pwaStore';
import { useAuthStore } from '../../stores/authStore';
import { listMutations, type OfflineMutation } from '../../lib/offlineStore';
import { resolveOfflineConflict, syncOfflineWrites } from '../../lib/offlineMutations';
import { invalidateQueryCache } from '../../lib/queryCache';

export function NetworkStatusBanner() {
  const isOnline = usePwaStore((s) => s.isOnline);
  const userId = useAuthStore((state) => state.user?.id);
  const [conflicts, setConflicts] = useState<OfflineMutation[]>([]);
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

  useEffect(() => {
    if (!userId) return;
    let active = true;
    const refresh = () => void listMutations(userId).then((items) => {
      if (active) setConflicts(items.filter((item) => item.status === 'conflict'));
    }).catch(() => undefined);
    refresh();
    window.addEventListener('devos:offline-conflicts', refresh);
    window.addEventListener('online', refresh);
    return () => {
      active = false;
      window.removeEventListener('devos:offline-conflicts', refresh);
      window.removeEventListener('online', refresh);
    };
  }, [userId]);

  const resolveConflict = async (mutation: OfflineMutation, choice: 'local' | 'server') => {
    if (!userId) return;
    await resolveOfflineConflict(userId, mutation.id, choice);
    if (choice === 'local') await syncOfflineWrites(userId);
    invalidateQueryCache([mutation.entity === 'task' ? 'planner' : 'notes']);
    const remaining = await listMutations(userId);
    setConflicts(remaining.filter((item) => item.status === 'conflict'));
  };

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
          <span>You are offline. Task and note changes are saved on this device and will sync when you reconnect.</span>
        </motion.div>
      ) : userId && conflicts.length > 0 ? (
        <motion.div
          key="conflicts"
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
          className="bg-amber-950/90 border-b border-amber-700/60 text-amber-100 px-4 py-2 text-xs flex flex-col sm:flex-row items-center justify-center gap-2"
        >
          <span>{conflicts.length} offline change{conflicts.length === 1 ? '' : 's'} need a conflict choice.</span>
          <div className="flex gap-2">
            <button type="button" className="underline underline-offset-2" onClick={() => void resolveConflict(conflicts[0], 'local')}>Keep my version</button>
            <button type="button" className="underline underline-offset-2" onClick={() => void resolveConflict(conflicts[0], 'server')}>Use server version</button>
          </div>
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
