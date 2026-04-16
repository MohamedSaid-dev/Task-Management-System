import React, { useState, useEffect, useCallback } from 'react';
import { Employee, Task } from '../types';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Textarea } from './ui/textarea';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { QRCodeSVG } from 'qrcode.react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { Checkbox } from './ui/checkbox';
import ConfirmDialog from './ConfirmDialog';
import TaskDetailDialog from './TaskDetailDialog';
import { useToast } from './Toast';
import {
  PlusIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  TrashIcon,
  QrCodeIcon,
  ClipboardListIcon,
  UsersIcon,
  CalendarIcon,
  UserIcon,
  SearchIcon,
  MessageSquareIcon,
  PencilIcon,
  MoreVerticalIcon,
  AlertTriangleIcon,
  CheckIcon,
  RepeatIcon,
} from 'lucide-react';

interface AdminDashboardProps {
  page: 'tasks' | 'employees';
  currentUser: Employee;
}

const statusConfig = {
  'جديدة': { color: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400' },
  'قيد التنفيذ': { color: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400' },
  'مكتملة': { color: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400' },
};

const cycleLabels: Record<string, string> = {
  daily: 'يومي',
  weekly: 'أسبوعي',
  monthly: 'شهري',
};

const cycleOptions: { value: 'daily' | 'weekly' | 'monthly'; label: string }[] = [
  { value: 'daily', label: 'يومي' },
  { value: 'weekly', label: 'أسبوعي' },
  { value: 'monthly', label: 'شهري' },
];

type FilterType = 'all' | 'جديدة' | 'قيد التنفيذ' | 'مكتملة';

const taskFilters: { value: FilterType; label: string }[] = [
  { value: 'all', label: 'الكل' },
  { value: 'جديدة', label: 'جديدة' },
  { value: 'قيد التنفيذ', label: 'قيد التنفيذ' },
  { value: 'مكتملة', label: 'مكتملة' },
];

function MultiSelectEmployees({
  selected,
  onChange,
  employees,
  placeholder,
}: {
  selected: string[];
  onChange: (ids: string[]) => void;
  employees: Employee[];
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);

  const toggle = (id: string) => {
    if (selected.includes(id)) {
      onChange(selected.filter(s => s !== id));
    } else {
      onChange([...selected, id]);
    }
  };

  const nonAdminEmployees = employees.filter(e => e.role !== 'admin');
  const selectedNames = selected.map(id => nonAdminEmployees.find(e => e.id === id)?.name).filter(Boolean);

  return (
    <div>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger className="flex items-center justify-between w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 h-8 overflow-hidden">
          <span className={`truncate ${selectedNames.length > 0 ? 'text-foreground' : 'text-muted-foreground'}`}>
            {selectedNames.length > 0 ? selectedNames.join('، ') : (placeholder || 'اختر الموظفين')}
          </span>
          <ChevronDownIcon className="size-3.5 shrink-0 opacity-50" />
        </PopoverTrigger>
        <PopoverContent align="start" className="p-1 max-h-60 overflow-y-auto">
          {nonAdminEmployees.length === 0 ? (
            <p className="text-xs text-muted-foreground px-2 py-3 text-center">لا يوجد موظفين</p>
          ) : (
            nonAdminEmployees.map(emp => (
              <button
                key={emp.id}
                className="flex items-center gap-2 w-full rounded-md px-2.5 py-1.5 text-sm hover:bg-muted transition-colors"
                onClick={() => toggle(emp.id)}
              >
                <div className={`flex items-center justify-center size-4 rounded border ${selected.includes(emp.id) ? 'bg-primary border-primary text-primary-foreground' : 'border-muted-foreground/30'}`}>
                  {selected.includes(emp.id) && <CheckIcon className="size-3" />}
                </div>
                {emp.name}
              </button>
            ))
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}

export default function AdminDashboard({ page, currentUser }: AdminDashboardProps) {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [bulkNames, setBulkNames] = useState('');
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [taskSearch, setTaskSearch] = useState('');
  const [employeeSearch, setEmployeeSearch] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<{ type: 'task' | 'employee'; id: string; name: string } | null>(null);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDesc, setNewTaskDesc] = useState('');
  const [newTaskAssignees, setNewTaskAssignees] = useState<string[]>([]);
  const [newTaskParent, setNewTaskParent] = useState<string>('none');
  const [newParentOpen, setNewParentOpen] = useState(false);
  const [newTaskDueDate, setNewTaskDueDate] = useState('');
  const [newTaskRepeatable, setNewTaskRepeatable] = useState(false);
  const [newTaskRepeatCycle, setNewTaskRepeatCycle] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [newTaskRepeatChildren, setNewTaskRepeatChildren] = useState(false);

  const [expandedTasks, setExpandedTasks] = useState<Set<string>>(new Set());
  const [taskFilter, setTaskFilter] = useState<FilterType>('all');
  const [employeeFilter, setEmployeeFilter] = useState<string>('all');
  const [qrEmployee, setQrEmployee] = useState<Employee | null>(null);
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});

  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editAssignees, setEditAssignees] = useState<string[]>([]);
  const [editParent, setEditParent] = useState<string>('none');
  const [editParentOpen, setEditParentOpen] = useState(false);
  const [editDueDate, setEditDueDate] = useState('');
  const [editRepeatable, setEditRepeatable] = useState(false);
  const [editRepeatCycle, setEditRepeatCycle] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [editRepeatChildren, setEditRepeatChildren] = useState(false);

  const openEdit = (task: Task) => {
    setEditingTask(task);
    setEditTitle(task.title);
    setEditDesc(task.description || '');
    setEditAssignees(task.assignee_ids || []);
    setEditParent(task.parent_id || 'none');
    setEditDueDate(task.due_date ? task.due_date.split('T')[0] : '');
    setEditRepeatable(!!task.is_repeatable);
    setEditRepeatCycle((task.repeat_cycle as 'daily' | 'weekly' | 'monthly') || 'daily');
    setEditRepeatChildren(!!task.repeat_children);
  };

  const handleEditTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTask || !editTitle) return;
    const res = await fetch(`/api/tasks/${editingTask.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: editTitle,
        description: editDesc,
        assignee_ids: editAssignees,
        parent_id: editParent === 'none' ? null : editParent,
        due_date: editDueDate || null,
        is_repeatable: editRepeatable,
        repeat_cycle: editRepeatable ? editRepeatCycle : null,
        repeat_children: editRepeatable ? editRepeatChildren : false,
      })
    });
    if (res.ok) {
      setEditingTask(null);
      fetchData();
      toast('تم تعديل المهمة بنجاح');
    }
  };

  const { toast } = useToast();

  const fetchData = useCallback(async () => {
    const [empRes, taskRes, countsRes] = await Promise.all([
      fetch('/api/employees'),
      fetch('/api/tasks'),
      fetch('/api/comments/count')
    ]);
    setEmployees(await empRes.json());
    setTasks(await taskRes.json());
    setCommentCounts(await countsRes.json());
  }, []);

  useEffect(() => {
    fetchData();

    const handleNotification = () => fetchData();
    const handleOpenTask = (e: Event) => {
      const taskId = (e as CustomEvent).detail;
      const task = tasks.find(t => t.id === taskId);
      if (task) setSelectedTask(task);
    };
    window.addEventListener('notification-received', handleNotification);
    window.addEventListener('open-task', handleOpenTask);
    return () => {
      window.removeEventListener('notification-received', handleNotification);
      window.removeEventListener('open-task', handleOpenTask);
    };
  }, [fetchData, tasks]);

  const handleBulkAdd = async () => {
    const names = bulkNames.split('\n').map(n => n.trim()).filter(n => n);
    if (names.length === 0) return;

    const res = await fetch('/api/employees/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ employees: names.map(name => ({ name })) })
    });

    if (res.ok) {
      setBulkNames('');
      fetchData();
      toast(`تم إضافة ${names.length} موظف بنجاح`);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle) return;

    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: newTaskTitle,
        description: newTaskDesc,
        assignee_ids: newTaskAssignees,
        parent_id: newTaskParent === 'none' ? null : newTaskParent,
        due_date: newTaskDueDate || null,
        created_by: currentUser.id,
        is_repeatable: newTaskRepeatable,
        repeat_cycle: newTaskRepeatable ? newTaskRepeatCycle : null,
        repeat_children: newTaskRepeatable ? newTaskRepeatChildren : false,
      })
    });

    if (res.ok) {
      setNewTaskTitle('');
      setNewTaskDesc('');
      setNewTaskAssignees([]);
      setNewTaskParent('none');
      setNewTaskDueDate('');
      setNewTaskRepeatable(false);
      setNewTaskRepeatCycle('daily');
      setNewTaskRepeatChildren(false);
      setShowTaskForm(false);
      fetchData();
      toast('تم إضافة المهمة بنجاح');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === 'task') {
      await fetch(`/api/tasks/${deleteTarget.id}`, { method: 'DELETE' });
      toast('تم حذف المهمة');
    } else {
      await fetch(`/api/employees/${deleteTarget.id}`, { method: 'DELETE' });
      toast('تم حذف الموظف');
    }
    setDeleteTarget(null);
    fetchData();
  };

  const getMagicLink = (token: string) => `${window.location.origin}/?token=${token}`;

  const toggleExpanded = (id: string) => {
    setExpandedTasks(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const parentTasks = tasks.filter(t => !t.parent_id);
  const statusFilteredParents = taskFilter === 'all'
    ? parentTasks
    : parentTasks.filter(t => t.status === taskFilter);
  const employeeFilteredParents = employeeFilter === 'all'
    ? statusFilteredParents
    : employeeFilter === 'unassigned'
      ? statusFilteredParents.filter(t => !t.assignee_ids?.length)
      : statusFilteredParents.filter(t => t.assignee_ids?.includes(employeeFilter));
  const filteredParentTasks = employeeFilteredParents.filter(t =>
    taskSearch === '' || t.title.includes(taskSearch) || t.description?.includes(taskSearch)
  );

  const taskCounts = {
    all: parentTasks.length,
    'جديدة': parentTasks.filter(t => t.status === 'جديدة').length,
    'قيد التنفيذ': parentTasks.filter(t => t.status === 'قيد التنفيذ').length,
    'مكتملة': parentTasks.filter(t => t.status === 'مكتملة').length,
  };

  const isOverdue = (task: Task) => {
    if (!task.due_date || task.status === 'مكتملة') return false;
    return new Date(task.due_date) < new Date();
  };

  const overdueTasks = tasks.filter(t => isOverdue(t));

  const filteredEmployees = employees.filter(e =>
    employeeSearch === '' || e.name.includes(employeeSearch)
  );

  const getAssigneeNames = (ids: string[]) => {
    return ids.map(id => employees.find(e => e.id === id)?.name).filter(Boolean) as string[];
  };

  const handleStatusChange = async (taskId: string, newStatus: string) => {
    await fetch(`/api/tasks/${taskId}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus, changed_by: currentUser.id })
    });
    fetchData();
    toast('تم تحديث حالة المهمة');
  };

  if (page === 'employees') {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center size-10 rounded-lg bg-primary/10">
              <UsersIcon className="size-5 text-primary" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground">إدارة الموظفين</h2>
              <p className="text-sm text-muted-foreground">إضافة وإدارة فريق العمل</p>
            </div>
          </div>
          <Badge variant="secondary" className="hidden sm:inline-flex">{employees.filter(e => e.role !== 'admin').length} موظف</Badge>
        </div>

        <Card>
          <CardHeader className="border-b bg-muted/30">
            <CardTitle className="text-base flex items-center gap-2">
              <PlusIcon className="size-4" />
              إضافة موظفين جماعية
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-5">
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>أسماء الموظفين (كل اسم في سطر جديد)</Label>
                <Textarea
                  rows={4}
                  value={bulkNames}
                  onChange={e => setBulkNames(e.target.value)}
                  placeholder={"أحمد محمد\nسارة علي\nخالد عبدالله"}
                  className="resize-none"
                />
              </div>
              <Button onClick={handleBulkAdd} disabled={!bulkNames.trim()}>
                <PlusIcon className="size-4" />
                إضافة الموظفين
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b bg-muted/30">
            <div className="flex items-center justify-between gap-3">
              <CardTitle className="text-base">قائمة الموظفين</CardTitle>
              <div className="relative">
                <SearchIcon className="size-4 absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="بحث بالاسم..."
                  value={employeeSearch}
                  onChange={e => setEmployeeSearch(e.target.value)}
                  className="pr-8 h-8 text-sm w-full sm:w-48"
                />
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y">
              {filteredEmployees.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <UsersIcon className="size-8 mb-3 opacity-40" />
                  <p className="text-sm">لا يوجد موظفين</p>
                </div>
              ) : (
                filteredEmployees.map(emp => (
                  <div key={emp.id} className="flex items-center justify-between px-5 py-3 hover:bg-muted/30 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="flex items-center justify-center size-9 rounded-full bg-secondary text-secondary-foreground">
                        <UserIcon className="size-4" />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-foreground">{emp.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {emp.role === 'admin' ? 'مدير' : 'موظف'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {emp.role !== 'admin' && (
                        <>
                          <Button variant="ghost" size="sm" onClick={() => setQrEmployee(emp)}>
                            <QrCodeIcon className="size-4" />
                            <span className="hidden sm:inline">رمز الدخول</span>
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDeleteTarget({ type: 'employee', id: emp.id, name: emp.name })}
                          >
                            <TrashIcon className="size-4 text-destructive" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>

        <Dialog open={!!qrEmployee} onOpenChange={(open) => { if (!open) setQrEmployee(null); }}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="text-center">رمز دخول: {qrEmployee?.name}</DialogTitle>
            </DialogHeader>
            {qrEmployee && (
              <div className="flex flex-col items-center justify-center py-4 space-y-5">
                <div className="bg-white p-4 rounded-xl shadow-sm border">
                  <QRCodeSVG value={getMagicLink(qrEmployee.magic_token)} size={180} />
                </div>
                <div className="space-y-1.5 w-full">
                  <Label className="text-xs text-muted-foreground">Magic Link</Label>
                  <Input readOnly value={getMagicLink(qrEmployee.magic_token)} className="text-left font-mono text-xs" dir="ltr" />
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>

        <ConfirmDialog
          open={!!deleteTarget}
          onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
          title="تأكيد الحذف"
          description={`هل أنت متأكد من حذف "${deleteTarget?.name}"؟ هذا الإجراء لا يمكن التراجع عنه.`}
          confirmLabel="حذف"
          variant="destructive"
          onConfirm={handleDelete}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center size-10 rounded-lg bg-primary/10">
            <ClipboardListIcon className="size-5 text-primary" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-foreground">إدارة المهام</h2>
            <p className="text-sm text-muted-foreground">إنشاء وتتبع جميع المهام</p>
          </div>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <Badge variant="secondary" className="hidden sm:inline-flex">{parentTasks.length} مهمة</Badge>
          <Button onClick={() => setShowTaskForm(!showTaskForm)} size="sm">
            {showTaskForm ? <ChevronUpIcon className="size-4" /> : <PlusIcon className="size-4" />}
            <span className="hidden sm:inline">{showTaskForm ? 'إخفاء النموذج' : 'مهمة جديدة'}</span>
          </Button>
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

      <div className="flex items-center gap-2 flex-wrap">
        <div className="flex items-center gap-1 rounded-lg border bg-card p-1 overflow-x-auto">
          {taskFilters.map(f => (
            <button
              key={f.value}
              onClick={() => setTaskFilter(f.value)}
              className={`whitespace-nowrap px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                taskFilter === f.value
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted'
              }`}
            >
              {f.label}
              {taskCounts[f.value] > 0 && (
                <span className={`mr-1.5 text-xs ${taskFilter === f.value ? 'text-primary-foreground/70' : 'text-muted-foreground'}`}>
                  ({taskCounts[f.value]})
                </span>
              )}
            </button>
          ))}
        </div>
        <Popover>
          <PopoverTrigger className="flex items-center gap-1.5 rounded-lg border bg-card px-3 py-1.5 text-sm h-8">
            <UserIcon className="size-3.5" />
            <span className={employeeFilter === 'all' ? 'text-muted-foreground' : 'text-foreground'}>
              {employeeFilter === 'all'
                ? 'جميع الموظفين'
                : employeeFilter === 'unassigned'
                  ? 'بدون تعيين'
                  : employees.find(e => e.id === employeeFilter)?.name ?? ''}
            </span>
            <ChevronDownIcon className="size-3.5 opacity-50" />
          </PopoverTrigger>
          <PopoverContent align="start" className="p-1">
            <button
              className={`flex items-center gap-2 w-full rounded-md px-2.5 py-1.5 text-sm transition-colors ${employeeFilter === 'all' ? 'bg-muted' : 'hover:bg-muted'}`}
              onClick={() => setEmployeeFilter('all')}
            >
              جميع الموظفين
            </button>
            <button
              className={`flex items-center gap-2 w-full rounded-md px-2.5 py-1.5 text-sm transition-colors ${employeeFilter === 'unassigned' ? 'bg-muted' : 'hover:bg-muted'}`}
              onClick={() => setEmployeeFilter('unassigned')}
            >
              بدون تعيين
            </button>
            <div className="my-1 h-px bg-border" />
            {employees.filter(e => e.role !== 'admin').map(emp => (
              <button
                key={emp.id}
                className={`flex items-center gap-2 w-full rounded-md px-2.5 py-1.5 text-sm transition-colors ${employeeFilter === emp.id ? 'bg-muted' : 'hover:bg-muted'}`}
                onClick={() => setEmployeeFilter(emp.id)}
              >
                {emp.name}
              </button>
            ))}
          </PopoverContent>
        </Popover>
      </div>

      {showTaskForm && (
        <Card>
          <CardHeader className="border-b bg-muted/30">
            <CardTitle className="text-base">إنشاء مهمة جديدة</CardTitle>
          </CardHeader>
          <CardContent className="pt-5">
            <form onSubmit={handleCreateTask} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>عنوان المهمة *</Label>
                  <Input value={newTaskTitle} onChange={e => setNewTaskTitle(e.target.value)} required placeholder="أدخل عنوان المهمة" />
                </div>
                <div className="space-y-2">
                  <Label>الموظفين المسؤولين</Label>
                  <MultiSelectEmployees
                    selected={newTaskAssignees}
                    onChange={setNewTaskAssignees}
                    employees={employees}
                    placeholder="اختر الموظفين"
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label>الوصف</Label>
                  <Textarea value={newTaskDesc} onChange={e => setNewTaskDesc(e.target.value)} placeholder="وصف المهمة..." className="resize-none" rows={3} />
                </div>
                <div className="space-y-2">
                  <Label>تاريخ التسليم</Label>
                  <Input type="date" value={newTaskDueDate} onChange={e => setNewTaskDueDate(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>مهمة رئيسية</Label>
                  <div>
                    <Popover open={newParentOpen} onOpenChange={setNewParentOpen}>
                      <PopoverTrigger className="flex items-center justify-between w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 h-8">
                        <span className={newTaskParent === 'none' ? 'text-muted-foreground' : 'text-foreground'}>
                          {newTaskParent === 'none' ? 'مهمة رئيسية مستقلة' : parentTasks.find(t => t.id === newTaskParent)?.title ?? ''}
                        </span>
                        <ChevronDownIcon className="size-3.5 shrink-0 opacity-50" />
                      </PopoverTrigger>
                      <PopoverContent align="start" className="p-1 max-h-60 overflow-y-auto">
                        <button
                          className={`flex items-center gap-2 w-full rounded-md px-2.5 py-1.5 text-sm transition-colors ${newTaskParent === 'none' ? 'bg-muted' : 'hover:bg-muted'}`}
                          onClick={() => { setNewTaskParent('none'); setNewParentOpen(false); }}
                        >
                          مهمة رئيسية مستقلة
                        </button>
                        {parentTasks.map(task => (
                          <button
                            key={task.id}
                            className={`flex items-center gap-2 w-full rounded-md px-2.5 py-1.5 text-sm transition-colors ${newTaskParent === task.id ? 'bg-muted' : 'hover:bg-muted'}`}
                            onClick={() => { setNewTaskParent(task.id); setNewParentOpen(false); }}
                          >
                            <span>{task.title}</span>
                            {task.due_date && <span className="text-xs text-muted-foreground">{task.due_date}</span>}
                            {task.is_repeatable ? <span className="text-xs text-orange-500">مكررة</span> : null}
                          </button>
                        ))}
                      </PopoverContent>
                    </Popover>
                  </div>
                </div>
                <div className="space-y-3 md:col-span-2 border rounded-lg p-4 bg-muted/20">
                  <div className="flex items-center gap-2">
                    <Checkbox checked={newTaskRepeatable} onCheckedChange={(checked: boolean) => setNewTaskRepeatable(checked)} />
                    <Label className="cursor-pointer select-none" onClick={() => setNewTaskRepeatable(!newTaskRepeatable)}>مهمة متكررة</Label>
                  </div>
                  {newTaskRepeatable && (
                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label className="text-xs">دورة التكرار</Label>
                        <Popover>
                          <PopoverTrigger className="flex items-center justify-between w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 h-8">
                            <span className={cycleOptions.find(o => o.value === newTaskRepeatCycle)?.label ?? 'يومي'}>
                              {cycleOptions.find(o => o.value === newTaskRepeatCycle)?.label ?? 'يومي'}
                            </span>
                            <ChevronDownIcon className="size-3.5 shrink-0 opacity-50" />
                          </PopoverTrigger>
                          <PopoverContent align="start" className="p-1">
                            {cycleOptions.map(opt => (
                              <button
                                key={opt.value}
                                className={`flex items-center gap-2 w-full rounded-md px-2.5 py-1.5 text-sm transition-colors ${newTaskRepeatCycle === opt.value ? 'bg-muted' : 'hover:bg-muted'}`}
                                onClick={() => setNewTaskRepeatCycle(opt.value)}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </PopoverContent>
                        </Popover>
                      </div>
                      <div className="flex items-center gap-2 pt-5">
                        <Checkbox checked={newTaskRepeatChildren} onCheckedChange={(checked: boolean) => setNewTaskRepeatChildren(checked)} />
                        <Label className="text-xs cursor-pointer select-none" onClick={() => setNewTaskRepeatChildren(!newTaskRepeatChildren)}>المهام الفرعية مكررة أيضاً</Label>
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <Button type="submit">إضافة المهمة</Button>
                <Button type="button" variant="outline" onClick={() => setShowTaskForm(false)}>إلغاء</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="border-b bg-muted/30 pb-3">
          <div className="flex items-center justify-between gap-3">
            <CardTitle className="text-base">قائمة المهام</CardTitle>
            <div className="relative">
              <SearchIcon className="size-4 absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="بحث في المهام..."
                value={taskSearch}
                onChange={e => setTaskSearch(e.target.value)}
                className="pr-8 h-8 text-sm w-full sm:w-52"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {filteredParentTasks.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <ClipboardListIcon className="size-10 mb-3 opacity-30" />
              <p className="text-sm font-medium">لا توجد مهام</p>
              <p className="text-xs mt-1">ابدأ بإضافة مهمة جديدة</p>
            </div>
          ) : (
            <div className="divide-y">
              {filteredParentTasks.map(parent => {
                const subTasks = tasks.filter(t => t.parent_id === parent.id);
                const assigneeNames = getAssigneeNames(parent.assignee_ids || []);
                const isExpanded = expandedTasks.has(parent.id);
                const doneSubs = subTasks.filter(s => s.status === 'مكتملة').length;
                const hasSubs = subTasks.length > 0;

                return (
                  <div key={parent.id}>
                    <div
                      className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 px-4 sm:px-5 py-4 hover:bg-muted/30 transition-colors cursor-pointer"
                      onClick={() => { if (hasSubs) toggleExpanded(parent.id); }}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-nowrap overflow-hidden">
                          <span className="font-medium text-sm text-foreground truncate">{parent.title}</span>
                          {isOverdue(parent) && (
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
                          {assigneeNames.length > 0 && (
                            <span className="flex items-center gap-1 text-xs text-muted-foreground">
                              <UsersIcon className="size-3" />
                              {assigneeNames.join('، ')}
                            </span>
                          )}
                          {parent.due_date && (
                            <span className={`flex items-center gap-1 text-xs ${isOverdue(parent) ? 'text-red-600 dark:text-red-400 font-medium' : 'text-muted-foreground'}`}>
                              <CalendarIcon className="size-3" />
                              {parent.due_date}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 sm:gap-3 shrink-0">
                        {hasSubs && (
                          <span className="text-xs text-muted-foreground tabular-nums">
                            مهام فرعية {doneSubs}/{subTasks.length}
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
                          {hasSubs && (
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
                              <div className="my-1 h-px bg-border" />
                              <button
                                className="flex items-center gap-2 w-full rounded-md px-2.5 py-1.5 text-sm hover:bg-muted transition-colors"
                                onClick={() => openEdit(parent)}
                              >
                                <PencilIcon className="size-3.5" />
                                تعديل
                              </button>
                              <button
                                className="flex items-center gap-2 w-full rounded-md px-2.5 py-1.5 text-sm text-destructive hover:bg-destructive/10 transition-colors"
                                onClick={() => setDeleteTarget({ type: 'task', id: parent.id, name: parent.title })}
                              >
                                <TrashIcon className="size-3.5" />
                                حذف
                              </button>
                            </PopoverContent>
                          </Popover>
                        </div>
                      </div>
                    </div>

                    {isExpanded && hasSubs && (
                      <div className="bg-muted/20 border-t">
                        {subTasks.map(sub => {
                           const subAssigneeNames = getAssigneeNames(sub.assignee_ids || []);
                           return (
                             <div key={sub.id} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 px-4 sm:px-5 py-3 sm:pr-12 border-b last:border-0 hover:bg-muted/30 transition-colors">
                                     <div className="flex-1 min-w-0">
                                      <div className="flex items-center gap-2 flex-nowrap overflow-hidden">
                                        <span className="text-sm text-foreground truncate">{sub.title}</span>
                                        {isOverdue(sub) && (
                                          <span className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400 shrink-0">
                                            متأخرة
                                          </span>
                                        )}
                                        {!!sub.is_repeatable && sub.repeat_cycle && (
                                          <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400 shrink-0">
                                            <RepeatIcon className="size-3" />
                                            {cycleLabels[sub.repeat_cycle] || sub.repeat_cycle}
                                          </span>
                                        )}
                                        {sub.repeat_parent_id && (
                                          <span className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium bg-violet-100 text-violet-800 dark:bg-violet-900/30 dark:text-violet-400 shrink-0">
                                            مهمة متكررة
                                          </span>
                                        )}
                                      </div>
                                     {sub.description && (
                                       <p className="text-xs text-muted-foreground mt-1 line-clamp-2 sm:truncate sm:max-w-md">{sub.description}</p>
                                     )}
                                     <div className="flex items-center gap-3 mt-1 flex-wrap">
                                       {subAssigneeNames.length > 0 && (
                                         <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                           <UsersIcon className="size-3" />
                                           {subAssigneeNames.join('، ')}
                                         </span>
                                       )}
                                       {sub.due_date && (
                                         <span className={`flex items-center gap-1 text-xs ${isOverdue(sub) ? 'text-red-600 dark:text-red-400 font-medium' : 'text-muted-foreground'}`}>
                                           <CalendarIcon className="size-3" />
                                           {sub.due_date}
                                         </span>
                                       )}
                                     </div>
                                   </div>
                                   <div className="flex items-center justify-start gap-2 sm:gap-3 shrink-0 flex-wrap sm:flex-nowrap">
                                    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${statusConfig[sub.status as keyof typeof statusConfig].color}`}>
                                      {sub.status}
                                    </span>
                                   <Button
                                     variant="ghost"
                                     size="icon-xs"
                                     onClick={() => setSelectedTask(sub)}
                                     title="المحادثة"
                                     className="relative"
                                   >
                                     <MessageSquareIcon className="size-3.5 text-muted-foreground" />
                                     {commentCounts[sub.id] > 0 && (
                                       <span className="absolute -top-0.5 -right-0.5 flex size-3.5 items-center justify-center rounded-full bg-primary text-[8px] font-bold text-primary-foreground">
                                         {commentCounts[sub.id]}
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
                                           disabled={sub.status === s}
                                           className={`flex items-center gap-2 w-full rounded-md px-2.5 py-1 text-sm transition-colors ${sub.status === s ? 'text-muted-foreground opacity-50' : 'hover:bg-muted'}`}
                                           onClick={() => { handleStatusChange(sub.id, s); }}
                                         >
                                           <span className={`inline-flex items-center rounded px-1.5 py-px text-[10px] font-medium ${statusConfig[s].color}`}>{s}</span>
                                         </button>
                                       ))}
                                       <div className="my-1 h-px bg-border" />
                                       <button
                                         className="flex items-center gap-2 w-full rounded-md px-2.5 py-1.5 text-sm hover:bg-muted transition-colors"
                                         onClick={() => openEdit(sub)}
                                       >
                                         <PencilIcon className="size-3.5" />
                                         تعديل
                                       </button>
                                       <button
                                         className="flex items-center gap-2 w-full rounded-md px-2.5 py-1.5 text-sm text-destructive hover:bg-destructive/10 transition-colors"
                                         onClick={() => setDeleteTarget({ type: 'task', id: sub.id, name: sub.title })}
                                       >
                                         <TrashIcon className="size-3.5" />
                                         حذف
                                       </button>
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
            </div>
          )}
        </CardContent>
      </Card>

      <TaskDetailDialog
        task={selectedTask}
        open={!!selectedTask}
        onOpenChange={(open) => { if (!open) setSelectedTask(null); }}
        currentUser={currentUser}
        employees={employees}
        onStatusChange={handleStatusChange}
        onUpdate={fetchData}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        title="تأكيد حذف المهمة"
        description={`هل أنت متأكد من حذف "${deleteTarget?.name}"؟ سيتم حذف جميع المهام الفرعية المرتبطة أيضاً.`}
        confirmLabel="حذف المهمة"
        variant="destructive"
        onConfirm={handleDelete}
      />

      <Dialog open={!!editingTask} onOpenChange={(open) => { if (!open) setEditingTask(null); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>تعديل المهمة</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleEditTask} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>عنوان المهمة *</Label>
                <Input value={editTitle} onChange={e => setEditTitle(e.target.value)} required placeholder="أدخل عنوان المهمة" />
              </div>
              <div className="space-y-2">
                <Label>الموظفين المسؤولين</Label>
                <MultiSelectEmployees
                  selected={editAssignees}
                  onChange={setEditAssignees}
                  employees={employees}
                  placeholder="اختر الموظفين"
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label>الوصف</Label>
                <Textarea value={editDesc} onChange={e => setEditDesc(e.target.value)} placeholder="وصف المهمة..." className="resize-none" rows={3} />
              </div>
              <div className="space-y-2">
                <Label>تاريخ التسليم</Label>
                <Input type="date" value={editDueDate} onChange={e => setEditDueDate(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>مهمة رئيسية</Label>
                <div>
                  <Popover open={editParentOpen} onOpenChange={setEditParentOpen}>
                    <PopoverTrigger className="flex items-center justify-between w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 h-8">
                      <span className={editParent === 'none' ? 'text-muted-foreground' : 'text-foreground'}>
                        {editParent === 'none' ? 'مهمة رئيسية مستقلة' : parentTasks.find(t => t.id === editParent)?.title ?? ''}
                      </span>
                      <ChevronDownIcon className="size-3.5 shrink-0 opacity-50" />
                    </PopoverTrigger>
                    <PopoverContent align="start" className="p-1 max-h-60 overflow-y-auto">
                      <button
                        className={`flex items-center gap-2 w-full rounded-md px-2.5 py-1.5 text-sm transition-colors ${editParent === 'none' ? 'bg-muted' : 'hover:bg-muted'}`}
                        onClick={() => { setEditParent('none'); setEditParentOpen(false); }}
                      >
                        مهمة رئيسية مستقلة
                      </button>
                      {parentTasks.filter(t => t.id !== editingTask?.id).map(task => (
                        <button
                          key={task.id}
                          className={`flex items-center gap-2 w-full rounded-md px-2.5 py-1.5 text-sm transition-colors ${editParent === task.id ? 'bg-muted' : 'hover:bg-muted'}`}
                          onClick={() => { setEditParent(task.id); setEditParentOpen(false); }}
                        >
                          <span>{task.title}</span>
                          {task.due_date && <span className="text-xs text-muted-foreground">{task.due_date}</span>}
                          {task.is_repeatable ? <span className="text-xs text-orange-500">مكررة</span> : null}
                        </button>
                      ))}
                    </PopoverContent>
                  </Popover>
                </div>
              </div>
              <div className="space-y-3 md:col-span-2 border rounded-lg p-4 bg-muted/20">
                <div className="flex items-center gap-2">
                  <Checkbox checked={editRepeatable} onCheckedChange={(checked: boolean) => setEditRepeatable(checked)} />
                  <Label className="cursor-pointer select-none" onClick={() => setEditRepeatable(!editRepeatable)}>مهمة متكررة</Label>
                </div>
                {editRepeatable && (
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label className="text-xs">دورة التكرار</Label>
                      <Popover>
                        <PopoverTrigger className="flex items-center justify-between w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 h-8">
                          <span>
                            {cycleOptions.find(o => o.value === editRepeatCycle)?.label ?? 'يومي'}
                          </span>
                          <ChevronDownIcon className="size-3.5 shrink-0 opacity-50" />
                        </PopoverTrigger>
                        <PopoverContent align="start" className="p-1">
                          {cycleOptions.map(opt => (
                            <button
                              key={opt.value}
                              className={`flex items-center gap-2 w-full rounded-md px-2.5 py-1.5 text-sm transition-colors ${editRepeatCycle === opt.value ? 'bg-muted' : 'hover:bg-muted'}`}
                              onClick={() => setEditRepeatCycle(opt.value)}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </PopoverContent>
                      </Popover>
                    </div>
                    <div className="flex items-center gap-2 pt-5">
                      <Checkbox checked={editRepeatChildren} onCheckedChange={(checked: boolean) => setEditRepeatChildren(checked)} />
                      <Label className="text-xs cursor-pointer select-none" onClick={() => setEditRepeatChildren(!editRepeatChildren)}>المهام الفرعية مكررة أيضاً</Label>
                    </div>
                  </div>
                )}
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <Button type="submit">حفظ التعديلات</Button>
              <Button type="button" variant="outline" onClick={() => setEditingTask(null)}>إلغاء</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
