import { useState, useEffect, useCallback } from 'react';
import { DownloadIcon, XIcon } from 'lucide-react';
import { Button } from './ui/button';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      const dismissed = localStorage.getItem('pwa-install-dismissed');
      if (!dismissed) {
        setShow(true);
      }
    };

    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstall = useCallback(async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const result = await deferredPrompt.userChoice;
    if (result.outcome === 'accepted') {
      setDeferredPrompt(null);
      setShow(false);
    }
  }, [deferredPrompt]);

  const handleDismiss = useCallback(() => {
    setShow(false);
    localStorage.setItem('pwa-install-dismissed', '1');
  }, []);

  if (!show || !deferredPrompt) return null;

  return (
    <div className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-md animate-in slide-in-from-bottom-4 fade-in duration-300">
      <div className="bg-card border rounded-xl shadow-lg p-4 flex items-center gap-3">
        <div className="flex items-center justify-center size-10 rounded-lg bg-primary/10 shrink-0">
          <DownloadIcon className="size-5 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-foreground">تثبيت التطبيق</p>
          <p className="text-xs text-muted-foreground mt-0.5">أضف نظام إدارة المهام إلى شاشتك الرئيسية للوصول السريع</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Button size="sm" onClick={handleInstall} className="text-xs h-8">
            تثبيت
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={handleDismiss}>
            <XIcon className="size-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
