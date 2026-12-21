import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { RefreshCw, X } from 'lucide-react';
import { usePwaStore } from '../../stores/pwaStore';
import { applySwUpdate } from '../../lib/pwa';
import { Button } from '../ui/button';
import { toast } from 'sonner';

export function SwUpdateBanner() {
  const updateAvailable = usePwaStore((s) => s.updateAvailable);
  const [dismissed, setDismissed] = useState(false);

  return (
    <AnimatePresence>
      {updateAvailable && !dismissed && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="bg-primary/15 border-b border-primary/30 text-foreground px-4 py-2 text-xs flex items-center justify-between gap-3 shrink-0"
        >
          <span>A new version of DevOS is ready. Save open edits and sync queued changes before updating.</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              size="sm"
              onClick={() => void applySwUpdate().then((result) => {
                if (result === 'pending') toast.info('Sync or resolve your offline changes before updating.');
              })}
              className="h-7 px-3 text-xs gap-1.5"
            >
              <RefreshCw className="w-3 h-3" />
              Update now
            </Button>
            <button
              type="button"
              onClick={() => setDismissed(true)}
              aria-label="Remind later"
              title="Later"
              className="h-7 w-7 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary/60 flex items-center justify-center transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
