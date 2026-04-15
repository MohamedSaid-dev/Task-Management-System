import React, { useState, useEffect, useRef, useCallback } from 'react';
import { BellIcon, CheckCheckIcon } from 'lucide-react';
import { Notification } from '../types';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { ScrollArea } from './ui/scroll-area';
import { Button } from './ui/button';
import { showNativeNotification } from '../lib/pushNotifications';

interface NotificationsProps {
  userId: string;
}

function relativeTime(dateStr: string): string {
  const now = new Date();
  const date = new Date(dateStr);
  const diffMs = now.getTime() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffSec < 60) return 'الآن';
  if (diffMin < 60) return `منذ ${diffMin} دقيقة`;
  if (diffHour < 24) return `منذ ${diffHour} ساعة`;
  if (diffDay < 7) return `منذ ${diffDay} يوم`;
  return date.toLocaleDateString('ar-EG');
}

const shownNotifIds = new Set<string>();

export default function Notifications({ userId }: NotificationsProps) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [open, setOpen] = useState(false);
  const userIdRef = useRef(userId);
  userIdRef.current = userId;
  const isInitialLoad = useRef(true);

  const fetchNotifications = useCallback(async () => {
    const res = await fetch(`/api/notifications?userId=${userIdRef.current}`);
    if (res.ok) {
      const fresh = await res.json();
      if (!isInitialLoad.current) {
        const newNotifs = fresh.filter((n: Notification) => !shownNotifIds.has(n.id) && n.is_read === 0);
        for (const n of newNotifs) {
          shownNotifIds.add(n.id);
          showNativeNotification('نظام إدارة المهام', {
            body: n.message,
            tag: n.id,
            data: { task_id: n.task_id } as any,
          });
        }
      } else {
        for (const n of fresh as Notification[]) {
          shownNotifIds.add(n.id);
        }
        isInitialLoad.current = false;
      }
      setNotifications(fresh);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();

    const es = new EventSource(`/api/notifications/stream?userId=${userId}`);
    es.onmessage = () => {
      fetchNotifications();
      window.dispatchEvent(new CustomEvent('notification-received'));
    };

    return () => {
      es.close();
    };
  }, [userId, fetchNotifications]);

  const handleOpenChange = (newOpen: boolean) => {
    setOpen(newOpen);
    if (newOpen) {
      fetchNotifications();
    }
  };

  const markAsRead = async (id: string) => {
    await fetch(`/api/notifications/${id}/read`, { method: 'PUT' });
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: 1 } : n));
  };

  const markAllAsRead = async () => {
    await fetch('/api/notifications/read-all', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId })
    });
    setNotifications(prev => prev.map(n => ({ ...n, is_read: 1 })));
  };

  const unreadCount = notifications.filter(n => n.is_read === 0).length;

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          <BellIcon className="size-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-destructive text-[10px] font-bold text-white">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end">
        <div className="px-4 py-3 border-b bg-muted/30">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-foreground">الإشعارات</h3>
              {unreadCount > 0 && (
                <p className="text-[11px] text-muted-foreground mt-0.5">{unreadCount} إشعار غير مقروء</p>
              )}
            </div>
            {unreadCount > 0 && (
              <Button variant="ghost" size="sm" className="h-7 text-xs gap-1.5" onClick={markAllAsRead}>
                <CheckCheckIcon className="size-3.5" />
                تعليم الكل كمقروء
              </Button>
            )}
          </div>
        </div>
        <ScrollArea className="h-80">
          {notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-muted-foreground">
              <BellIcon className="size-6 mb-2 opacity-30" />
              <p className="text-xs">لا توجد إشعارات</p>
            </div>
          ) : (
            <div className="flex flex-col">
              {notifications.map(notif => (
                <div
                  key={notif.id}
                  className={`px-4 py-3 border-b last:border-0 hover:bg-muted/50 transition-colors cursor-pointer ${
                    notif.is_read === 0 ? 'bg-primary/5' : ''
                  }`}
                  onClick={() => {
                    if (notif.is_read === 0) markAsRead(notif.id);
                    if (notif.task_id) {
                      setOpen(false);
                      window.dispatchEvent(new CustomEvent('open-task', { detail: notif.task_id }));
                    }
                  }}
                >
                  <div className="flex items-start gap-2.5">
                    <div className={`mt-1 size-2 rounded-full shrink-0 ${notif.is_read === 0 ? 'bg-primary' : 'bg-transparent'}`} />
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm leading-relaxed ${notif.is_read === 0 ? 'font-medium text-foreground' : 'text-muted-foreground'}`}>
                        {notif.message}
                      </p>
                      <span className="text-[11px] text-muted-foreground mt-1 block">
                        {relativeTime(notif.created_at)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
