import React, { useEffect } from 'react';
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

interface AppLayoutProps {
  children: React.ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const { pathname } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { openCaptureModal, openAssistant } = usePwaStore();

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

  return (
    <div className="flex h-[100dvh] overflow-hidden bg-background">
      <Sidebar />
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        <NetworkStatusBanner />
        <SwUpdateBanner />
        <Topbar />
        <main
          id="app-main-scroll"
          className="flex-1 overflow-y-auto px-4 pt-3 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] md:p-6 md:pb-6 mobile-obsidian-bg md:bg-background os-mobile-shell"
        >
          <div key={pathname} className="os-view-enter md:animate-none">
            {children}
          </div>
        </main>
      </div>
      <MobileBottomNav />
      <CaptureModal />
      <AssistantDrawer />
      <CommandPalette />
    </div>
  );
}
