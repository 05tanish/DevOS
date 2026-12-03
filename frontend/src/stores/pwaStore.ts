import { create } from 'zustand';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

export type PwaPlatform = 'ios' | 'android' | 'desktop';

interface PwaState {
  isOnline: boolean;
  isStandalone: boolean;
  platform: PwaPlatform;
  deferredPrompt: BeforeInstallPromptEvent | null;
  updateAvailable: boolean;
  waitingWorker: ServiceWorker | null;
  installModalOpen: boolean;
  captureModalOpen: boolean;
  assistantOpen: boolean;
  mobileNavOpen: boolean;
  setOnline: (online: boolean) => void;
  setStandalone: (standalone: boolean) => void;
  setPlatform: (platform: PwaPlatform) => void;
  setDeferredPrompt: (prompt: BeforeInstallPromptEvent | null) => void;
  setUpdateAvailable: (worker: ServiceWorker | null) => void;
  openInstallModal: () => void;
  closeInstallModal: () => void;
  openCaptureModal: () => void;
  closeCaptureModal: () => void;
  openAssistant: () => void;
  closeAssistant: () => void;
  setMobileNavOpen: (open: boolean) => void;
}

export const usePwaStore = create<PwaState>((set) => ({
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  isStandalone: false,
  platform: 'desktop',
  deferredPrompt: null,
  updateAvailable: false,
  waitingWorker: null,
  installModalOpen: false,
  captureModalOpen: false,
  assistantOpen: false,
  mobileNavOpen: false,
  setOnline: (isOnline) => set({ isOnline }),
  setStandalone: (isStandalone) => set({ isStandalone }),
  setPlatform: (platform) => set({ platform }),
  setDeferredPrompt: (deferredPrompt) => set({ deferredPrompt }),
  setUpdateAvailable: (waitingWorker) =>
    set({ updateAvailable: !!waitingWorker, waitingWorker }),
  openInstallModal: () => set({ installModalOpen: true }),
  closeInstallModal: () => set({ installModalOpen: false }),
  openCaptureModal: () => set({ captureModalOpen: true }),
  closeCaptureModal: () => set({ captureModalOpen: false }),
  openAssistant: () => set({ assistantOpen: true }),
  closeAssistant: () => set({ assistantOpen: false }),
  setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
}));
