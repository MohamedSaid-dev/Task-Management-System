import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ThemeProvider } from './components/ThemeProvider';
import { registerServiceWorker, requestNotificationPermission, subscribeToPush } from './lib/pushNotifications';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </StrictMode>,
);

registerServiceWorker();

window.addEventListener('login-success', ((e: CustomEvent) => {
  const userId = e.detail as string;
  requestNotificationPermission().then((granted) => {
    if (granted) {
      subscribeToPush(userId);
    }
  });
}) as EventListener);
