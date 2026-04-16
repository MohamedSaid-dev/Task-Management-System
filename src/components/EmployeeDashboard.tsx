import React, { useState, useEffect } from 'react';
import { Employee, Task } from '../types';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { useToast } from './Toast';
import TaskDetailDialog from './TaskDetailDialog';
import {
  ClipboardListIcon,
  CalendarIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  MessageSquareIcon,
  MoreVerticalIcon,
  AlertTriangleIcon,
  UserIcon,
  RepeatIcon,
} from 'lucide-react';

const cycleLabels: Record<string, string> = {
  daily: 'يومي',
  weekly: 'أسبوعي',
  monthly: 'شهري',
};

interface EmployeeDashboardProps {
  user: Employee;
}

type FilterType = 'all' | 'جديدة' | 'قيد التنفيذ' | 'مكتملة';

const statusConfig = {
  'جديدة': { label: 'جديدة', color: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400' },
  'قيد التنفيذ': { label: 'قيد التنفيذ', color: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400' },
  'مكتملة': { label: 'مكتملة', color: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400' },
};

const filters: { value: FilterType; label: string }[] = [
  { value: 'all', label: 'الكل' },
  { value: 'جديدة', label: 'جديدة' },
  { value: 'قيد التنفيذ', label: 'قيد التنفيذ' },
  { value: 'مكتملة', label: 'مكتملة' },
];

export default function EmployeeDashboard({ user }: EmployeeDashboardProps) {
  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [filter, setFilter] = useState<FilterType>('all');
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [expandedTasks, setExpandedTasks] = useState<Set<string>>(new Set());
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});

  const { toast } = useToast();

  const fetchTasks = async () => {
    const [taskRes, countsRes] = await Promise.all([
      fetch('/api/tasks'),
      fetch('/api/comments/count')
    ]);
    setAllTasks(await taskRes.json());
    setCommentCounts(await countsRes.json());
  };

  useEffect(() => {
    fetchTasks();

    const handleNotification = () => fetchTasks();
    const handleOpenTask = (e: Event) => {
      const taskId = (e as CustomEvent).detail;
      const task = allTasks.find(t => t.id === taskId);
      if (task) setSelectedTask(task);
    };
    window.addEventListener('notification-received', handleNotification);
    window.addEventListener('open-task', handleOpenTask);
    return () => {
      window.removeEventListener('notification-received', handleNotification);
      window.removeEventListener('open-task', handleOpenTask);
    };
  }, [user.id, allTasks]);

  const handleStatusChange = async (taskId: string, newStatus: string) => {
    await fetch(`/api/tasks/${taskId}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus, changed_by: user.id })
    });
    fetchTasks();
    toast('تم تحديث حالة المهمة');
  };

  const toggleExpanded = (id: string) => {
    setExpandedTasks(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const isOverdue = (task: Task) => {
    if (!task.due_date || task.status === 'مكتملة') return false;
    return new Date(task.due_date) < new Date();
  };

  const myTasks = allTasks.filter(t => t.assignee_ids?.includes(user.id));
  const overdueTasks = myTasks.filter(t => isOverdue(t));

  const filteredMyTasks = filter === 'all' ? myTasks : myTasks.filter(t => t.status === filter);

  const myParentTasks = filteredMyTasks.filter(t => !t.parent_id);
  const standaloneSubTasks = filteredMyTasks.filter(t =>
    t.parent_id && !filteredMyTasks.some(p => p.id === t.parent_id)
  );

  const counts = {
    all: myTasks.length,
    'جديدة': myTasks.filter(t => t.status === 'جديدة').length,
    'قيد التنفيذ': myTasks.filter(t => t.status === 'قيد التنفيذ').length,
    'مكتملة': myTasks.filter(t => t.status === 'مكتملة').length,
  };

  const isEmpty = myParentTasks.length === 0 && standaloneSubTasks.length === 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center size-10 rounded-lg bg-primary/10">
            <ClipboardListIcon className="size-5 text-primary" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-foreground">مهامك</h2>
            <p className="text-sm text-muted-foreground">تتبع تقدمك في المهام المسندة إليك</p>
          </div>
        </div>
      </div>

      {overdueTasks.length > 0 && (
        <div className="flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 dark:border-red-900/50 dark:bg-red-900/20 px-4 py-3">
          <AlertTriangleIcon className="size-5 text-red-600 dark:text-red-400 shrink-0" />
          <p className="text-sm font-medium text-red-800 dark:text-red-300">
            {overdueTasks.length} مهمة متأخرة عن الموعد المحدد
          </p>
        </div>
      )}

       <div className="flex items-center gap-1 rounded-lg border bg-card p-1 w-full overflow-x-auto">
          {filters.map(f => (
            <button
              key={f.value}
              onClick={() => setFilter(f.value)}
              className={`whitespace-nowrap px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                filter === f.value
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted'
              }`}
            >
              {f.label}
              {counts[f.value] > 0 && (
                <span className={`mr-1 text-xs ${filter === f.value ? 'text-primary-foreground/70' : 'text-muted-foreground'}`}>
                  ({counts[f.value]})
                </span>
              )}
            </button>
          ))}
        </div>

      {isEmpty ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 text-muted-foreground">
            <ClipboardListIcon className="size-10 mb-3 opacity-30" />
            <p className="text-sm font-medium">
              {filter === 'all' ? 'لا توجد مهام مسندة إليك' : `لا توجد مهام ${filter}`}
            </p>
            <p className="text-xs mt-1">ستظهر هنا عندما يتم تعيين مهام لك</p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="border-b bg-muted/30 pb-3">
            <CardTitle className="text-base">قائمة المهام</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y">
              {myParentTasks.map(parent => {
                const childTasks = filteredMyTasks.filter(t => t.parent_id === parent.id);
                const hasChildren = childTasks.length > 0;
                const isExpanded = expandedTasks.has(parent.id);
                const doneChildren = childTasks.filter(c => c.status === 'مكتملة').length;
                const overdue = isOverdue(parent);

                return (
                  <div key={parent.id}>
                    <div
                      className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 px-4 sm:px-5 py-4 hover:bg-muted/30 transition-colors cursor-pointer"
                      onClick={() => { if (hasChildren) toggleExpanded(parent.id); }}
                    >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-nowrap overflow-hidden">
                             <span className="font-medium text-sm text-foreground truncate">{parent.title}</span>
                             {overdue && (
                               <span className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400 shrink-0">
                                 متأخرة
                               </span>
                             )}
                             {!!parent.is_repeatable && parent.repeat_cycle && (
                              <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400 shrink-0">
                                <RepeatIcon className="size-3" />
                                {cycleLabels[parent.repeat_cycle] || parent.repeat_cycle}
                              </span>
                            )}
                            {parent.repeat_parent_id && (
                              <span className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium bg-violet-100 text-violet-800 dark:bg-violet-900/30 dark:text-violet-400 shrink-0">
                                مهمة متكررة
                              </span>
                            )}
                         </div>
                         {parent.description && (
                           <p className="text-xs text-muted-foreground mt-1 line-clamp-2 sm:truncate sm:max-w-md">{parent.description}</p>
                         )}
                         <div className="flex items-center gap-3 mt-1 flex-wrap">
                           {parent.due_date && (
                             <span className={`flex items-center gap-1 text-xs ${overdue ? 'text-red-600 dark:text-red-400 font-medium' : 'text-muted-foreground'}`}>
                               <CalendarIcon className="size-3" />
                               {parent.due_date}
                             </span>
                           )}
                         </div>
                       </div>

                        <div className="flex items-center justify-between gap-2 sm:gap-3 shrink-0">
                          {hasChildren && (
                            <span className="text-xs text-muted-foreground tabular-nums">
                              مهام فرعية {doneChildren}/{childTasks.length}
                            </span>
                          )}
                          <div className="flex items-center gap-2 sm:gap-3 flex-wrap sm:flex-nowrap">
                            <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${statusConfig[parent.status as keyof typeof statusConfig].color}`}>
                              {parent.status}
                            </span>
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              onClick={(e) => { e.stopPropagation(); setSelectedTask(parent); }}
                              title="المحادثة"
                              className="relative"
                            >
                              <MessageSquareIcon className="size-3.5 text-muted-foreground" />
                              {commentCounts[parent.id] > 0 && (
                                <span className="absolute -top-0.5 -right-0.5 flex size-3.5 items-center justify-center rounded-full bg-primary text-[8px] font-bold text-primary-foreground">
                                  {commentCounts[parent.id]}
                                </span>
                              )}
                            </Button>
                            {hasChildren && (
                              <Button
                                variant="ghost"
                                size="icon-xs"
                                onClick={(e) => { e.stopPropagation(); toggleExpanded(parent.id); }}
                              >
                                {isExpanded ? <ChevronUpIcon className="size-3.5 text-muted-foreground" /> : <ChevronDownIcon className="size-3.5 text-muted-foreground" />}
                              </Button>
                            )}
                            <Popover>
                              <PopoverTrigger
                                className="inline-flex items-center justify-center size-7 rounded-md hover:bg-muted transition-colors"
                                onClick={(e: React.MouseEvent) => e.stopPropagation()}
                              >
                                <MoreVerticalIcon className="size-3.5 text-muted-foreground" />
                              </PopoverTrigger>
                              <PopoverContent align="end" className="w-40 p-1">
                                <p className="px-2.5 py-1 text-[10px] text-muted-foreground font-medium">تغيير الحالة</p>
                                {(['جديدة', 'قيد التنفيذ', 'مكتملة'] as const).map(s => (
                                  <button
                                    key={s}
                                    disabled={parent.status === s}
                                    className={`flex items-center gap-2 w-full rounded-md px-2.5 py-1 text-sm transition-colors ${parent.status === s ? 'text-muted-foreground opacity-50' : 'hover:bg-muted'}`}
                                    onClick={() => { handleStatusChange(parent.id, s); }}
                                  >
                                    <span className={`inline-flex items-center rounded px-1.5 py-px text-[10px] font-medium ${statusConfig[s].color}`}>{s}</span>
                                  </button>
                                ))}
                              </PopoverContent>
                            </Popover>
                          </div>
                        </div>
                      </div>

                    {isExpanded && hasChildren && (
                      <div className="bg-muted/20 border-t">
                        {childTasks.map(child => {
                           const childOverdue = isOverdue(child);
                           return (
                             <div key={child.id} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 px-4 sm:px-5 py-3 sm:pr-12 border-b last:border-0 hover:bg-muted/30 transition-colors">
                                 <div className="flex-1 min-w-0">
                                   <div className="flex items-center gap-2 flex-nowrap overflow-hidden">
                                      <span className="text-sm text-foreground truncate">{child.title}</span>
                                      {childOverdue && (
                                        <span className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400 shrink-0">
                                          متأخرة
                                        </span>
                                      )}
                                       {!!child.is_repeatable && child.repeat_cycle && (
                                        <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400 shrink-0">
                                          <RepeatIcon className="size-3" />
                                          {cycleLabels[child.repeat_cycle] || child.repeat_cycle}
                                        </span>
                                      )}
                                      {child.repeat_parent_id && (
                                        <span className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium bg-violet-100 text-violet-800 dark:bg-violet-900/30 dark:text-violet-400 shrink-0">
                                          مهمة متكررة
                                        </span>
                                      )}
                                   </div>
                                  {child.description && (
                                    <p className="text-xs text-muted-foreground mt-1 line-clamp-2 sm:truncate sm:max-w-md">{child.description}</p>
                                  )}
                                  <div className="flex items-center gap-3 mt-1 flex-wrap">
                                    {child.due_date && (
                                      <span className={`flex items-center gap-1 text-xs ${childOverdue ? 'text-red-600 dark:text-red-400 font-medium' : 'text-muted-foreground'}`}>
                                        <CalendarIcon className="size-3" />
                                        {child.due_date}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                 <div className="flex items-center justify-start gap-2 sm:gap-3 shrink-0 flex-wrap sm:flex-nowrap">
                                  <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${statusConfig[child.status as keyof typeof statusConfig].color}`}>
                                    {child.status}
                                  </span>
                                  <Button
                                    variant="ghost"
                                    size="icon-xs"
                                    onClick={() => setSelectedTask(child)}
                                    title="المحادثة"
                                    className="relative"
                                  >
                                    <MessageSquareIcon className="size-3.5 text-muted-foreground" />
                                    {commentCounts[child.id] > 0 && (
                                      <span className="absolute -top-0.5 -right-0.5 flex size-3.5 items-center justify-center rounded-full bg-primary text-[8px] font-bold text-primary-foreground">
                                        {commentCounts[child.id]}
                                      </span>
                                    )}
                                  </Button>
                                  <Popover>
                                    <PopoverTrigger
                                      className="inline-flex items-center justify-center size-7 rounded-md hover:bg-muted transition-colors"
                                      onClick={(e: React.MouseEvent) => e.stopPropagation()}
                                    >
                                      <MoreVerticalIcon className="size-3.5 text-muted-foreground" />
                                    </PopoverTrigger>
                                    <PopoverContent align="end" className="w-40 p-1">
                                      <p className="px-2.5 py-1 text-[10px] text-muted-foreground font-medium">تغيير الحالة</p>
                                      {(['جديدة', 'قيد التنفيذ', 'مكتملة'] as const).map(s => (
                                        <button
                                          key={s}
                                          disabled={child.status === s}
                                          className={`flex items-center gap-2 w-full rounded-md px-2.5 py-1 text-sm transition-colors ${child.status === s ? 'text-muted-foreground opacity-50' : 'hover:bg-muted'}`}
                                          onClick={() => { handleStatusChange(child.id, s); }}
                                        >
                                          <span className={`inline-flex items-center rounded px-1.5 py-px text-[10px] font-medium ${statusConfig[s].color}`}>{s}</span>
                                        </button>
                                      ))}
                                    </PopoverContent>
                                  </Popover>
                                </div>
                              </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              {standaloneSubTasks.map(task => {
                const parentTask = allTasks.find(t => t.id === task.parent_id);
                const overdue = isOverdue(task);

                 return (
                   <div key={task.id} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 px-4 sm:px-5 py-4 hover:bg-muted/30 transition-colors">
                       <div className="flex-1 min-w-0">
                         <div className="flex items-center gap-2 flex-nowrap overflow-hidden">
                           <span className="font-medium text-sm text-foreground truncate">{task.title}</span>
                           {overdue && (
                             <span className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400 shrink-0">
                               متأخرة
                             </span>
                           )}
                           {!!task.is_repeatable && task.repeat_cycle && (
                             <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400 shrink-0">
                               <RepeatIcon className="size-3" />
                               {cycleLabels[task.repeat_cycle] || task.repeat_cycle}
                             </span>
                           )}
                           {task.repeat_parent_id && (
                             <span className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium bg-violet-100 text-violet-800 dark:bg-violet-900/30 dark:text-violet-400 shrink-0">
                               مهمة متكررة
                             </span>
                           )}
                         </div>
                        {task.description && (
                          <p className="text-xs text-muted-foreground mt-1 line-clamp-2 sm:truncate sm:max-w-md">{task.description}</p>
                        )}
                        <div className="flex items-center gap-3 mt-1 flex-wrap">
                          {parentTask && (
                            <span className="flex items-center gap-1 text-xs text-muted-foreground">
                              <UserIcon className="size-3" />
                              تابع لـ: {parentTask.title}
                            </span>
                          )}
                          {task.due_date && (
                            <span className={`flex items-center gap-1 text-xs ${overdue ? 'text-red-600 dark:text-red-400 font-medium' : 'text-muted-foreground'}`}>
                              <CalendarIcon className="size-3" />
                              {task.due_date}
                            </span>
                          )}
                        </div>
                      </div>
                       <div className="flex items-center justify-start gap-2 sm:gap-3 shrink-0 flex-wrap sm:flex-nowrap">
                         <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${statusConfig[task.status as keyof typeof statusConfig].color}`}>
                           {task.status}
                         </span>
                         <Button
                           variant="ghost"
                           size="icon-xs"
                           onClick={() => setSelectedTask(task)}
                           title="المحادثة"
                           className="relative"
                         >
                           <MessageSquareIcon className="size-3.5 text-muted-foreground" />
                           {commentCounts[task.id] > 0 && (
                             <span className="absolute -top-0.5 -right-0.5 flex size-3.5 items-center justify-center rounded-full bg-primary text-[8px] font-bold text-primary-foreground">
                               {commentCounts[task.id]}
                             </span>
                           )}
                         </Button>
                         <Popover>
                           <PopoverTrigger
                             className="inline-flex items-center justify-center size-7 rounded-md hover:bg-muted transition-colors"
                             onClick={(e: React.MouseEvent) => e.stopPropagation()}
                           >
                             <MoreVerticalIcon className="size-3.5 text-muted-foreground" />
                           </PopoverTrigger>
                           <PopoverContent align="end" className="w-40 p-1">
                             <p className="px-2.5 py-1 text-[10px] text-muted-foreground font-medium">تغيير الحالة</p>
                             {(['جديدة', 'قيد التنفيذ', 'مكتملة'] as const).map(s => (
                               <button
                                 key={s}
                                 disabled={task.status === s}
                                 className={`flex items-center gap-2 w-full rounded-md px-2.5 py-1 text-sm transition-colors ${task.status === s ? 'text-muted-foreground opacity-50' : 'hover:bg-muted'}`}
                                 onClick={() => { handleStatusChange(task.id, s); }}
                               >
                                 <span className={`inline-flex items-center rounded px-1.5 py-px text-[10px] font-medium ${statusConfig[s].color}`}>{s}</span>
                               </button>
                             ))}
                           </PopoverContent>
                         </Popover>
                       </div>
                     </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      <TaskDetailDialog
        task={selectedTask}
        open={!!selectedTask}
        onOpenChange={(open) => { if (!open) setSelectedTask(null); }}
        currentUser={user}
        onStatusChange={handleStatusChange}
        onUpdate={fetchTasks}
      />
    </div>
  );
}
