import { useState, useEffect, useRef } from 'react';
import { Task, TaskComment, Employee } from '../types';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';

import { Button } from './ui/button';
import { Textarea } from './ui/textarea';
import { Badge } from './ui/badge';
import { useToast } from './Toast';
import {
  SendIcon,
  CalendarIcon,
  UserIcon,
  MessageSquareIcon,
  ClockIcon,
  ShieldIcon,
  RepeatIcon,
} from 'lucide-react';

const cycleLabels: Record<string, string> = {
  daily: 'يومي',
  weekly: 'أسبوعي',
  monthly: 'شهري',
};

interface TaskDetailDialogProps {
  task: Task | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentUser: Employee;
  employees?: Employee[];
  onStatusChange?: (taskId: string, newStatus: string) => void;
  onUpdate?: () => void;
}

const statusConfig = {
  'جديدة': { color: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400' },
  'قيد التنفيذ': { color: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400' },
  'مكتملة': { color: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400' },
};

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
  return date.toLocaleDateString('ar-EG', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function formatFullDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('ar-EG', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function TaskDetailDialog({
  task,
  open,
  onOpenChange,
  currentUser,
  employees = [],
  onStatusChange,
  onUpdate,
}: TaskDetailDialogProps) {
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (task && open) {
      fetchComments();
      setNewComment('');
    }
  }, [task, open]);

  useEffect(() => {
    if (!task || !open) return;
    const eventSource = new EventSource(`/api/tasks/${task.id}/comments/stream`);
    eventSource.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data);
        if (data.type === 'new') {
          fetchComments();
        }
      } catch {}
    };
    return () => {
      eventSource.close();
    };
  }, [task, open]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [comments]);

  const fetchComments = async () => {
    if (!task) return;
    const res = await fetch(`/api/tasks/${task.id}/comments`);
    if (res.ok) {
      setComments(await res.json());
    }
  };

  const handleSendComment = async () => {
    if (!task || !newComment.trim()) return;
    setSending(true);
    try {
      const res = await fetch(`/api/tasks/${task.id}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          author_id: currentUser.id,
          content: newComment.trim(),
        }),
      });
      if (res.ok) {
        setNewComment('');
        fetchComments();
        onUpdate?.();
      }
    } finally {
      setSending(false);
    }
  };


  if (!task) return null;

  const assigneeNames = (task.assignee_ids || []).map(id => employees.find(e => e.id === id)?.name).filter(Boolean) as string[];
  const parentTask = task.parent_id ? employees : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
       <DialogContent className="sm:max-w-2xl max-h-[95vh] h-[95vh] sm:h-auto flex flex-col p-0 m-0 rounded-none sm:rounded-lg">
        <DialogHeader className="px-5 pt-5 pl-10 pb-4 border-b shrink-0">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              <DialogTitle className="text-lg leading-snug">{task.title}</DialogTitle>
              <div className="flex items-center gap-2 mt-2 flex-wrap">
                <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${statusConfig[task.status].color}`}>
                  {task.status}
                </span>
                {!!task.is_repeatable && task.repeat_cycle && (
                  <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400">
                    <RepeatIcon className="size-3" />
                    {cycleLabels[task.repeat_cycle] || task.repeat_cycle}
                  </span>
                )}
                {task.repeat_parent_id && (
                  <span className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium bg-violet-100 text-violet-800 dark:bg-violet-900/30 dark:text-violet-400">
                    مهمة متكررة
                  </span>
                )}
                {assigneeNames.length > 0 && (
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <UserIcon className="size-3" />
                    {assigneeNames.join('، ')}
                  </span>
                )}
                {task.due_date && (
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <CalendarIcon className="size-3" />
                    {task.due_date}
                  </span>
                )}
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <ClockIcon className="size-3" />
                  {relativeTime(task.created_at)}
                </span>
              </div>
            </div>

          </div>
           {task.description && (
             <p className="text-sm text-muted-foreground mt-3 leading-relaxed line-clamp-3">{task.description}</p>
           )}
        </DialogHeader>

        <div className="flex-1 min-h-0 flex flex-col">
          <div className="px-5 py-3 border-b bg-muted/20 shrink-0">
            <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <MessageSquareIcon className="size-4" />
              المحادثة
              {comments.length > 0 && (
                <Badge variant="secondary" className="text-[10px] h-5">{comments.length}</Badge>
              )}
            </div>
          </div>

          <div dir="ltr" ref={scrollRef} className="flex-1 overflow-y-auto min-h-0 px-5 py-4 space-y-4">
            {comments.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                <MessageSquareIcon className="size-8 mb-2 opacity-25" />
                <p className="text-xs">لا توجد تعليقات بعد</p>
                <p className="text-[11px] mt-0.5">ابدأ المحادثة حول هذه المهمة</p>
              </div>
            ) : (
              comments.map((comment) => {
                const isAdmin = comment.author_role === 'admin';
                const isSelf = comment.author_id === currentUser.id;

                return (
                  <div key={comment.id} className={`flex gap-3 ${isSelf ? 'flex-row-reverse' : ''}`}>
                    <div className={`flex items-center justify-center size-8 rounded-full shrink-0 text-xs font-bold ${
                      isAdmin
                        ? 'bg-primary/10 text-primary'
                        : 'bg-secondary text-secondary-foreground'
                    }`}>
                      {isAdmin ? <ShieldIcon className="size-4" /> : <UserIcon className="size-4" />}
                    </div>
                     <div className={`max-w-[85%] sm:max-w-[75%] flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}>
                      <div className={`flex items-center gap-2 mb-1 ${isSelf ? 'flex-row-reverse' : ''}`}>
                        <span className="text-xs font-medium text-foreground">{comment.author_name}</span>
                        {isAdmin && (
                          <span className="text-[10px] text-primary bg-primary/10 rounded px-1.5 py-0.5">مدير</span>
                        )}
                        <span className="text-[11px] text-muted-foreground" title={formatFullDate(comment.created_at)}>
                          {relativeTime(comment.created_at)}
                        </span>
                      </div>
                      <div className={`rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                        isSelf
                          ? 'bg-primary text-primary-foreground rounded-se-sm'
                          : 'bg-muted text-foreground rounded-ss-sm'
                      }`}>
                        {comment.content}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="px-5 py-3 border-t bg-card shrink-0">
          <div className="flex gap-2">
            <Textarea
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="اكتب تعليقاً..."
              className="resize-none min-h-[40px] max-h-24"
              rows={1}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendComment();
                }
              }}
            />
             <Button
               size="icon"
               onClick={handleSendComment}
               disabled={!newComment.trim() || sending}
               className="shrink-0 self-end h-10 w-10"
             >
              <SendIcon className="size-4" />
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
