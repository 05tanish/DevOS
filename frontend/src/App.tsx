import { BrowserRouter } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { Toaster } from 'sonner';
import { AppRouter } from './router';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InstallAppModal } from './components/pwa/InstallAppModal';

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <BrowserRouter>
          <AppRouter />
          <InstallAppModal />
          <Toaster
            position="top-right"
            richColors
            toastOptions={{
              style: {
                background: 'hsl(231 20% 12%)',
                border: '1px solid hsl(225 12% 19%)',
                color: 'hsl(0 0% 96%)',
              },
            }}
          />
        </BrowserRouter>
      </MotionConfig>
    </ErrorBoundary>
  );
}
