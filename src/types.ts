export interface Employee {
  id: string;
  name: string;
  role: 'admin' | 'employee';
  magic_token: string;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  status: 'جديدة' | 'قيد التنفيذ' | 'مكتملة';
  assignee_ids: string[];
  parent_id: string | null;
  due_date: string | null;
  created_at: string;
  is_repeatable: number;
  repeat_cycle: 'daily' | 'weekly' | 'monthly' | null;
  repeat_children: number;
  repeat_parent_id: string | null;
}

export interface Notification {
  id: string;
  user_id: string;
  message: string;
  task_id: string | null;
  is_read: number;
  created_at: string;
}

export interface TaskComment {
  id: string;
  task_id: string;
  author_id: string;
  content: string;
  created_at: string;
  author_name: string;
  author_role: 'admin' | 'employee';
}
