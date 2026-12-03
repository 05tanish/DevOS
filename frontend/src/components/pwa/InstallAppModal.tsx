import { useEffect, useRef } from 'react';
import { Download, Smartphone, Share, PlusSquare, Monitor, X, CheckCircle2, Info } from 'lucide-react';
import { usePwaStore } from '../../stores/pwaStore';
import { triggerNativeInstall } from '../../lib/pwa';
import { Button } from '../ui/button';

export function InstallAppModal() {
  const { installModalOpen, closeInstallModal, deferredPrompt, platform, isStandalone } = usePwaStore();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (installModalOpen && !dialog.open) {
      dialog.showModal();
    } else if (!installModalOpen && dialog.open) {
      dialog.close();
    }
  }, [installModalOpen]);

  const handleInstallClick = async () => {
    const outcome = await triggerNativeInstall();
    if (outcome === 'accepted') {
      closeInstallModal();
    }
  };

  const handlePointerBackdropClick = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const rect = dialog.getBoundingClientRect();
    const outside =
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom;
    if (outside) closeInstallModal();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="install-pwa-title"
      onClose={closeInstallModal}
      onPointerUp={handlePointerBackdropClick}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-border bg-card p-0 text-foreground shadow-2xl backdrop:bg-black/70"
    >
      <div className="p-5 space-y-4">
        <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4 text-primary" />
            </div>
            <div>
              <h1 id="install-pwa-title" className="text-sm font-semibold text-foreground">
                Install DevOS App
              </h1>
              <p className="text-xs text-muted-foreground">
                Standalone app experience for mobile & desktop
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeInstallModal}
            aria-label="Close install dialog"
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isStandalone ? (
          <div className="rounded-lg bg-emerald-950/40 border border-emerald-700/40 p-3 flex items-center gap-2.5 text-xs text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>DevOS is already running in standalone app mode on this device.</span>
          </div>
        ) : (
          <>
            {deferredPrompt && (
              <div className="rounded-lg bg-primary/10 border border-primary/25 p-3.5 space-y-2.5">
                <p className="text-xs text-foreground">
                  Your browser supports direct one-tap installation.
                </p>
                <Button type="button" onClick={handleInstallClick} className="w-full gap-2">
                  <Download className="w-4 h-4" />
                  Install DevOS Now
                </Button>
              </div>
            )}

            {platform === 'ios' && (
              <div className="rounded-lg bg-secondary/50 border border-border p-3.5 space-y-2.5 text-xs">
                <p className="font-semibold text-foreground flex items-center gap-1.5">
                  <Share className="w-3.5 h-3.5 text-primary" />
                  iOS Safari — Add to Home Screen
                </p>
                <ol className="list-decimal list-inside space-y-1.5 text-muted-foreground">
                  <li>Open DevOS in <strong className="text-foreground">Safari</strong> (not an in-app browser).</li>
                  <li>Tap the <strong className="text-foreground">Share</strong> button in the toolbar.</li>
                  <li className="flex items-center gap-1 flex-wrap">
                    Scroll down and tap <PlusSquare className="w-3.5 h-3.5 inline text-primary" /> <strong className="text-foreground">Add to Home Screen</strong>.
                  </li>
                  <li>Launch DevOS from your Home Screen icon to enable standalone mode and Web Push (iOS 16.4+).</li>
                </ol>
              </div>
            )}

            {platform === 'android' && !deferredPrompt && (
              <div className="rounded-lg bg-secondary/50 border border-border p-3.5 space-y-2 text-xs">
                <p className="font-semibold text-foreground">Android Chrome Installation</p>
                <ol className="list-decimal list-inside space-y-1 text-muted-foreground">
                  <li>Open DevOS over HTTPS in Chrome.</li>
                  <li>Tap the <strong className="text-foreground">⋮ menu</strong> in the top-right corner.</li>
                  <li>Select <strong className="text-foreground">Install app</strong> or <strong className="text-foreground">Add to Home screen</strong>.</li>
                </ol>
              </div>
            )}

            {platform === 'desktop' && !deferredPrompt && (
              <div className="rounded-lg bg-secondary/50 border border-border p-3.5 space-y-2 text-xs">
                <p className="font-semibold text-foreground flex items-center gap-1.5">
                  <Monitor className="w-3.5 h-3.5 text-primary" />
                  Desktop Chrome / Edge Installation
                </p>
                <p className="text-muted-foreground">
                  Look for the <strong className="text-foreground">Install DevOS</strong> icon in the browser address bar, or open the browser menu and choose <strong className="text-foreground">Save and share → Install DevOS</strong>.
                </p>
              </div>
            )}
          </>
        )}

        <div className="rounded-lg bg-secondary/30 border border-border p-3 flex items-start gap-2 text-[11px] text-muted-foreground">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-primary" />
          <span>
            Platform note: Camera capture and Web Push require HTTPS (or localhost). iOS Web Push works only when DevOS is installed to the Home Screen on iOS 16.4+.
          </span>
        </div>
      </div>
    </dialog>
  );
}
