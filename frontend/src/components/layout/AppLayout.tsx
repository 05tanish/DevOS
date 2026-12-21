import React, { useEffect, useRef } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { CommandPalette } from './CommandPalette';
import { NetworkStatusBanner } from '../pwa/NetworkStatusBanner';
import { SwUpdateBanner } from '../pwa/SwUpdateBanner';
import { MobileBottomNav } from '../pwa/MobileBottomNav';
import { CaptureModal } from '../capture/CaptureModal';
import { AssistantDrawer } from '../assistant/AssistantDrawer';
import { usePwaStore } from '../../stores/pwaStore';
import { useAuthStore } from '../../stores/authStore';
import { syncOfflineWrites } from '../../lib/offlineMutations';
import { invalidateQueryCache } from '../../lib/queryCache';

interface AppLayoutProps {
  children: React.ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const { openCaptureModal, openAssistant } = usePwaStore();
  const userId = useAuthStore((state) => state.user?.id);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);

  useEffect(() => {
    const action = searchParams.get('action');
    if (action === 'capture') {
      openCaptureModal();
      searchParams.delete('action');
      setSearchParams(searchParams, { replace: true });
    } else if (action === 'assistant') {
      openAssistant();
      searchParams.delete('action');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, openCaptureModal, openAssistant]);

  useEffect(() => {
    if (!userId) return;
    let syncing = false;
    const sync = async () => {
      if (syncing || !navigator.onLine) return;
      syncing = true;
      try {
        const result = await syncOfflineWrites(userId);
        if (result.synced) invalidateQueryCache(['planner', 'notes', 'dashboard', 'analytics']);
        window.dispatchEvent(new CustomEvent('devos:offline-conflicts', { detail: result.conflicts }));
      } finally {
        syncing = false;
      }
    };
    void sync();
    window.addEventListener('online', sync);
    return () => window.removeEventListener('online', sync);
  }, [userId]);

  return (
    <div className="flex h-[100dvh] overflow-hidden bg-background">
      <Sidebar />
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        <NetworkStatusBanner />
        <SwUpdateBanner />
        <a
          href="#workspace-main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:text-foreground focus:shadow-lg"
        >
          Skip to content
        </a>
        <Topbar />
        <main
          id="workspace-main"
          ref={mainRef}
          tabIndex={-1}
          className="flex-1 min-w-0 overflow-y-auto p-4 md:p-6 pb-24 md:pb-6 mobile-obsidian-bg md:bg-background"
        >
          {children}
        </main>
      </div>
      <MobileBottomNav />
      <CaptureModal />
      <AssistantDrawer />
      <CommandPalette />
    </div>
  );
}
