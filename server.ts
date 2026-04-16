import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import cors from 'cors';
import Database from 'better-sqlite3';
import { v4 as uuidv4 } from 'uuid';
import { EventEmitter } from 'events';
import webpush from 'web-push';

const dbPath = process.env.DATABASE_PATH || 'data.db';
const db = new Database(dbPath);
const notificationEmitter = new EventEmitter();
const commentEmitter = new EventEmitter();
notificationEmitter.setMaxListeners(100);
commentEmitter.setMaxListeners(100);

const vapidKeys = webpush.generateVAPIDKeys();
webpush.setVapidDetails(
  'mailto:admin@taskmanager.local',
  vapidKeys.publicKey,
  vapidKeys.privateKey
);

function createNotification(userId: string, message: string, taskId?: string) {
  db.prepare('INSERT INTO notifications (id, user_id, message, task_id) VALUES (?, ?, ?, ?)')
    .run(uuidv4(), userId, message, taskId || null);
  notificationEmitter.emit('notification', userId);

  const subs = db.prepare('SELECT * FROM push_subscriptions WHERE user_id = ?').all(userId) as any[];
  for (const sub of subs) {
    const pushSubscription = {
      endpoint: sub.endpoint,
      keys: { p256dh: sub.p256dh, auth: sub.auth },
    };
    webpush.sendNotification(pushSubscription, JSON.stringify({
      title: 'نظام إدارة المهام',
      body: message,
      task_id: taskId || null,
    })).catch((err: any) => {
      if (err.statusCode === 410) {
        db.prepare('DELETE FROM push_subscriptions WHERE id = ?').run(sub.id);
      }
    });
  }
}

function fixDates<T extends Record<string, any>>(rows: T[], dateFields: (keyof T)[] = ['created_at' as keyof T]): T[] {
  return rows.map(row => {
    const fixed = { ...row };
    for (const field of dateFields) {
      if (fixed[field] && typeof fixed[field] === 'string' && !fixed[field].endsWith('Z')) {
        (fixed as any)[field] = fixed[field] + 'Z';
      }
    }
    return fixed;
  });
}

// Initialize DB schema
db.exec(`
  CREATE TABLE IF NOT EXISTS employees (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    magic_token TEXT UNIQUE
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    status TEXT DEFAULT 'جديدة',
    parent_id TEXT,
    due_date TEXT,
    due_notification_sent INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(parent_id) REFERENCES tasks(id)
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    message TEXT NOT NULL,
    task_id TEXT,
    is_read INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES employees(id),
    FOREIGN KEY(task_id) REFERENCES tasks(id)
  );

  CREATE TABLE IF NOT EXISTS task_comments (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    author_id TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(task_id) REFERENCES tasks(id) ON DELETE CASCADE,
    FOREIGN KEY(author_id) REFERENCES employees(id)
  );

  CREATE TABLE IF NOT EXISTS push_subscriptions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    endpoint TEXT NOT NULL,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES employees(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS task_assignees (
    task_id TEXT NOT NULL,
    employee_id TEXT NOT NULL,
    PRIMARY KEY(task_id, employee_id),
    FOREIGN KEY(task_id) REFERENCES tasks(id) ON DELETE CASCADE,
    FOREIGN KEY(employee_id) REFERENCES employees(id) ON DELETE CASCADE
  );
`);

try { db.exec('ALTER TABLE notifications ADD COLUMN task_id TEXT'); } catch {}
try { db.exec('ALTER TABLE tasks ADD COLUMN is_repeatable INTEGER DEFAULT 0'); } catch {}
try { db.exec('ALTER TABLE tasks ADD COLUMN repeat_cycle TEXT'); } catch {}
try { db.exec('ALTER TABLE tasks ADD COLUMN repeat_children INTEGER DEFAULT 0'); } catch {}
try { db.exec('ALTER TABLE tasks ADD COLUMN repeat_parent_id TEXT'); } catch {}

db.exec(`
  CREATE TABLE IF NOT EXISTS repeatable_tasks (
    task_id TEXT PRIMARY KEY,
    last_spawned_at TEXT,
    next_due_date TEXT,
    FOREIGN KEY(task_id) REFERENCES tasks(id) ON DELETE CASCADE
  )
`);

// Insert default admin if not exists
const adminToken = 'admin-secret-token';
const existingAdmin = db.prepare("SELECT id FROM employees WHERE role = 'admin'").get();
if (!existingAdmin) {
  const stmt = db.prepare('INSERT INTO employees (id, name, role, magic_token) VALUES (?, ?, ?, ?)');
  stmt.run(uuidv4(), 'المدير (Admin)', 'admin', adminToken);
}

function getNextDueDate(fromDate: string, cycle: string): string {
  const date = new Date(fromDate);
  switch (cycle) {
    case 'daily':
      date.setDate(date.getDate() + 1);
      break;
    case 'weekly':
      date.setDate(date.getDate() + 7);
      break;
    case 'monthly':
      date.setMonth(date.getMonth() + 1);
      break;
  }
  return date.toISOString().split('T')[0];
}

async function startServer() {
  const app = express();
  const PORT = parseInt(process.env.PORT || '3000', 10);

  app.use(cors());
  app.use(express.json());

  // API Routes
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  // Auth
  app.post('/api/auth/login', (req, res) => {
    const { token } = req.body;
    const employee = db.prepare('SELECT * FROM employees WHERE magic_token = ?').get(token);
    if (employee) {
      res.json({ success: true, user: employee });
    } else {
      res.status(401).json({ success: false, message: 'Invalid token' });
    }
  });

  // Employees
  app.get('/api/employees', (req, res) => {
    const employees = db.prepare('SELECT * FROM employees').all();
    res.json(employees);
  });

  app.post('/api/employees/bulk', (req, res) => {
    const { employees } = req.body;
    if (!Array.isArray(employees)) return res.status(400).json({ error: 'Invalid data' });

    const insert = db.prepare('INSERT INTO employees (id, name, role, magic_token) VALUES (?, ?, ?, ?)');
    const insertMany = db.transaction((emps) => {
      for (const emp of emps) {
        insert.run(uuidv4(), emp.name, 'employee', uuidv4());
      }
    });

    insertMany(employees);
    res.json({ success: true });
  });

  app.delete('/api/employees/:id', (req, res) => {
    const { id } = req.params;
    db.prepare('DELETE FROM task_assignees WHERE employee_id = ?').run(id);
    db.prepare('DELETE FROM employees WHERE id = ?').run(id);
    res.json({ success: true });
  });

  // Tasks
  app.get('/api/tasks', (req, res) => {
    const tasks = db.prepare('SELECT * FROM tasks').all() as any[];
    const assigneeRows = db.prepare('SELECT task_id, employee_id FROM task_assignees').all() as any[];
    const assigneeMap: Record<string, string[]> = {};
    for (const row of assigneeRows) {
      if (!assigneeMap[row.task_id]) assigneeMap[row.task_id] = [];
      assigneeMap[row.task_id].push(row.employee_id);
    }
    const result = fixDates(tasks).map((t: any) => ({ ...t, assignee_ids: assigneeMap[t.id] || [] }));
    res.json(result);
  });

  app.post('/api/tasks', (req, res) => {
    const { title, description, assignee_ids, parent_id, due_date, created_by, is_repeatable, repeat_cycle, repeat_children } = req.body;
    const id = uuidv4();
    const isRep = is_repeatable ? 1 : 0;
    const repCycle = isRep ? (repeat_cycle || 'daily') : null;
    const repChildren = isRep ? (repeat_children ? 1 : 0) : 0;
    let dueDate = due_date || null;

    if (isRep && !dueDate) {
      dueDate = getNextDueDate(new Date().toISOString().split('T')[0], repCycle || 'daily');
    }

    db.prepare('INSERT INTO tasks (id, title, description, parent_id, due_date, is_repeatable, repeat_cycle, repeat_children) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, title, description || '', parent_id || null, dueDate, isRep, repCycle, repChildren);

    if (isRep && repCycle) {
      const nextDue = getNextDueDate(dueDate!, repCycle);
      db.prepare('INSERT OR REPLACE INTO repeatable_tasks (task_id, last_spawned_at, next_due_date) VALUES (?, ?, ?)')
        .run(id, new Date().toISOString(), nextDue);
    }

    const ids: string[] = Array.isArray(assignee_ids) ? assignee_ids : (assignee_ids ? [assignee_ids] : []);
    const insertAssignee = db.prepare('INSERT OR IGNORE INTO task_assignees (task_id, employee_id) VALUES (?, ?)');
    for (const empId of ids) {
      insertAssignee.run(id, empId);
      createNotification(empId, `تم تعيين مهمة جديدة لك: ${title}`, id);
    }

    const admin = db.prepare('SELECT id FROM employees WHERE role = ?').get('admin') as any;
    if (admin && admin.id !== created_by && !ids.includes(admin.id)) {
      createNotification(admin.id, `تم إنشاء مهمة جديدة: ${title}`, id);
    }

    const newTask = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as any;
    const taskAssignees = db.prepare('SELECT employee_id FROM task_assignees WHERE task_id = ?').all(id) as any[];
    res.json(fixDates([{ ...newTask, assignee_ids: taskAssignees.map(r => r.employee_id) }])[0]);
  });

  app.put('/api/tasks/:id', (req, res) => {
    const { id } = req.params;
    const { title, description, assignee_ids, due_date, parent_id, is_repeatable, repeat_cycle, repeat_children } = req.body;
    const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as any;
    if (!task) return res.status(404).json({ error: 'Task not found' });

    const isRep = is_repeatable !== undefined ? (is_repeatable ? 1 : 0) : task.is_repeatable;
    const repCycle = isRep ? (repeat_cycle ?? task.repeat_cycle ?? 'daily') : null;
    const repChildren = isRep ? (repeat_children !== undefined ? (repeat_children ? 1 : 0) : task.repeat_children) : 0;

    db.prepare('UPDATE tasks SET title = ?, description = ?, due_date = ?, parent_id = ?, is_repeatable = ?, repeat_cycle = ?, repeat_children = ? WHERE id = ?')
      .run(title ?? task.title, description ?? task.description, due_date ?? task.due_date, parent_id ?? task.parent_id, isRep, repCycle, repChildren, id);

    if (isRep && repCycle) {
      const nextDue = getNextDueDate((due_date ?? task.due_date), repCycle);
      db.prepare('INSERT OR REPLACE INTO repeatable_tasks (task_id, last_spawned_at, next_due_date) VALUES (?, ?, ?)')
        .run(id, new Date().toISOString(), nextDue);
    } else {
      db.prepare('DELETE FROM repeatable_tasks WHERE task_id = ?').run(id);
    }

    if (assignee_ids !== undefined) {
      const newIds: string[] = Array.isArray(assignee_ids) ? assignee_ids : [];
      const oldRows = db.prepare('SELECT employee_id FROM task_assignees WHERE task_id = ?').all(id) as any[];
      const oldIds = oldRows.map(r => r.employee_id);

      db.prepare('DELETE FROM task_assignees WHERE task_id = ?').run(id);
      const insertAssignee = db.prepare('INSERT OR IGNORE INTO task_assignees (task_id, employee_id) VALUES (?, ?)');
      for (const empId of newIds) {
        insertAssignee.run(id, empId);
        if (!oldIds.includes(empId)) {
          createNotification(empId, `تم تعيينك على المهمة: ${title ?? task.title}`, id);
        }
      }
    }

    const updated = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as any;
    const taskAssignees = db.prepare('SELECT employee_id FROM task_assignees WHERE task_id = ?').all(id) as any[];
    res.json(fixDates([{ ...updated, assignee_ids: taskAssignees.map(r => r.employee_id) }])[0]);
  });

  app.put('/api/tasks/:id/status', (req, res) => {
    const { id } = req.params;
    const { status, changed_by } = req.body;
    
    const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as any;
    db.prepare('UPDATE tasks SET status = ? WHERE id = ?').run(status, id);

    const statusAr = status;
    const admin = db.prepare('SELECT id FROM employees WHERE role = ?').get('admin') as any;
    const assignees = db.prepare('SELECT employee_id FROM task_assignees WHERE task_id = ?').all(id) as any[];
    
    for (const row of assignees) {
      if (row.employee_id !== changed_by) {
        createNotification(row.employee_id, `تم تحديث حالة المهمة "${task.title}" إلى ${statusAr}`, id);
      }
    }

    if (admin && task && admin.id !== changed_by) {
      createNotification(admin.id, `تم تحديث حالة المهمة "${task.title}" إلى ${statusAr}`, id);
    }

    res.json({ success: true });
  });

  app.delete('/api/tasks/:id', (req, res) => {
    const { id } = req.params;
    db.prepare('DELETE FROM repeatable_tasks WHERE task_id = ?').run(id);
    db.prepare('DELETE FROM task_comments WHERE task_id IN (SELECT id FROM tasks WHERE id = ? OR parent_id = ?)').run(id, id);
    db.prepare('DELETE FROM task_assignees WHERE task_id IN (SELECT id FROM tasks WHERE id = ? OR parent_id = ?)').run(id, id);
    db.prepare('DELETE FROM tasks WHERE id = ? OR parent_id = ?').run(id, id);
    res.json({ success: true });
  });

  // Task Comments
  app.get('/api/comments/count', (req, res) => {
    const rows = db.prepare('SELECT task_id, COUNT(*) as count FROM task_comments GROUP BY task_id').all() as any[];
    const counts: Record<string, number> = {};
    for (const row of rows) counts[row.task_id] = row.count;
    res.json(counts);
  });

  app.get('/api/tasks/:id/comments', (req, res) => {
    const { id } = req.params;
    const comments = db.prepare(
      `SELECT c.*, e.name as author_name, e.role as author_role
       FROM task_comments c
       JOIN employees e ON c.author_id = e.id
       WHERE c.task_id = ?
       ORDER BY c.created_at ASC`
    ).all(id);
    res.json(fixDates(comments));
  });

  app.post('/api/tasks/:id/comments', (req, res) => {
    const { id } = req.params;
    const { author_id, content } = req.body;
    if (!author_id || !content) return res.status(400).json({ error: 'Missing fields' });

    const commentId = uuidv4();
    db.prepare('INSERT INTO task_comments (id, task_id, author_id, content) VALUES (?, ?, ?, ?)')
      .run(commentId, id, author_id, content);

    const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as any;
    if (task) {
      const author = db.prepare('SELECT * FROM employees WHERE id = ?').get(author_id) as any;
      const authorName = author ? author.name : 'مستخدم';
      const assignees = db.prepare('SELECT employee_id FROM task_assignees WHERE task_id = ?').all(id) as any[];
      const assigneeIds = assignees.map(r => r.employee_id);
      const admin = db.prepare('SELECT id FROM employees WHERE role = ?').get('admin') as any;

      const notifyTargets = new Set<string>();
      if (assigneeIds.includes(author_id)) {
        if (admin) notifyTargets.add(admin.id);
      } else {
        for (const aid of assigneeIds) notifyTargets.add(aid);
      }
      notifyTargets.delete(author_id);

      for (const uid of notifyTargets) {
        createNotification(uid, `تعليق جديد من ${authorName} على المهمة "${task.title}"`, id);
      }
    }

    const newComment = db.prepare(
      `SELECT c.*, e.name as author_name, e.role as author_role
       FROM task_comments c
       JOIN employees e ON c.author_id = e.id
       WHERE c.id = ?`
    ).get(commentId);
    commentEmitter.emit('comment', id);
    res.json(fixDates([newComment as any])[0]);
  });

  app.get('/api/tasks/:id/comments/stream', (req, res) => {
    const taskId = req.params.id;
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    res.write(':connected\n\n');

    const handler = (changedTaskId: string) => {
      if (changedTaskId === taskId) {
        res.write(`data: ${JSON.stringify({ type: 'new' })}\n\n`);
      }
    };

    commentEmitter.on('comment', handler);

    const heartbeat = setInterval(() => {
      res.write(':heartbeat\n\n');
    }, 30000);

    req.on('close', () => {
      clearInterval(heartbeat);
      commentEmitter.off('comment', handler);
    });
  });

  // Notifications
  app.get('/api/notifications', (req, res) => {
    const userId = req.query.userId;
    if (!userId) return res.status(400).json({ error: 'Missing userId' });
    const notifs = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC').all(userId);
    res.json(fixDates(notifs));
  });

  app.get('/api/notifications/stream', (req, res) => {
    const userId = req.query.userId as string;
    if (!userId) return res.status(400).json({ error: 'Missing userId' });

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    res.write(':connected\n\n');

    const handler = (notifiedUserId: string) => {
      if (notifiedUserId === userId) {
        res.write(`data: ${JSON.stringify({ type: 'new' })}\n\n`);
      }
    };

    notificationEmitter.on('notification', handler);

    const heartbeat = setInterval(() => {
      res.write(':heartbeat\n\n');
    }, 30000);

    req.on('close', () => {
      clearInterval(heartbeat);
      notificationEmitter.off('notification', handler);
    });
  });

  app.put('/api/notifications/:id/read', (req, res) => {
    const { id } = req.params;
    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(id);
    res.json({ success: true });
  });

  app.put('/api/notifications/read-all', (req, res) => {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: 'Missing userId' });
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0').run(userId);
    res.json({ success: true });
  });

  // Push Notifications
  app.get('/api/push/vapid-key', (_req, res) => {
    res.json({ publicKey: vapidKeys.publicKey });
  });

  app.post('/api/push/subscribe', (req, res) => {
    const { userId, subscription } = req.body;
    if (!userId || !subscription || !subscription.endpoint) {
      return res.status(400).json({ error: 'Missing fields' });
    }

    const existing = db.prepare('SELECT id FROM push_subscriptions WHERE endpoint = ?').get(subscription.endpoint);
    if (existing) {
      db.prepare('UPDATE push_subscriptions SET user_id = ?, p256dh = ?, auth = ? WHERE endpoint = ?')
        .run(userId, subscription.keys?.p256dh, subscription.keys?.auth, subscription.endpoint);
    } else {
      db.prepare('INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth) VALUES (?, ?, ?, ?, ?)')
        .run(uuidv4(), userId, subscription.endpoint, subscription.keys?.p256dh, subscription.keys?.auth);
    }

    res.json({ success: true });
  });

  app.post('/api/push/unsubscribe', (req, res) => {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: 'Missing userId' });
    db.prepare('DELETE FROM push_subscriptions WHERE user_id = ?').run(userId);
    res.json({ success: true });
  });

  // Settings
  app.get('/api/settings/admin', (_req, res) => {
    const admin = db.prepare("SELECT name, magic_token FROM employees WHERE role = 'admin'").get() as any;
    if (!admin) return res.status(404).json({ error: 'Admin not found' });
    res.json({ name: admin.name, token: admin.magic_token });
  });

  app.put('/api/settings/admin', (req, res) => {
    const { name, token } = req.body;
    const admin = db.prepare("SELECT id FROM employees WHERE role = 'admin'").get() as any;
    if (!admin) return res.status(404).json({ error: 'Admin not found' });

    if (name) {
      db.prepare('UPDATE employees SET name = ? WHERE id = ?').run(name, admin.id);
    }
    if (token) {
      db.prepare('UPDATE employees SET magic_token = ? WHERE id = ?').run(token, admin.id);
    }

    const updated = db.prepare("SELECT name, magic_token FROM employees WHERE role = 'admin'").get() as any;
    res.json({ success: true, name: updated.name, token: updated.magic_token });
  });

  app.delete('/api/settings/clear-db', (_req, res) => {
    db.transaction(() => {
      db.prepare('DELETE FROM task_comments').run();
      db.prepare('DELETE FROM task_assignees').run();
      db.prepare('DELETE FROM notifications').run();
      db.prepare('DELETE FROM push_subscriptions').run();
      db.prepare('DELETE FROM repeatable_tasks').run();
      db.prepare('DELETE FROM tasks').run();
      db.prepare("DELETE FROM employees WHERE role != 'admin'").run();
    })();
    res.json({ success: true });
  });

  // Check for due tasks every minute
  setInterval(() => {
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
    const tasks = db.prepare(`SELECT * FROM tasks WHERE due_date IS NOT NULL AND due_date <= ? AND status != 'مكتملة' AND due_notification_sent = 0`).all(tomorrow);
    
    if (tasks.length > 0) {
      const markSent = db.prepare('UPDATE tasks SET due_notification_sent = 1 WHERE id = ?');
      
      db.transaction((dueTasks: any[]) => {
        const admin = db.prepare('SELECT id FROM employees WHERE role = ?').get('admin') as any;
        for (const t of dueTasks) {
          const assignees = db.prepare('SELECT employee_id FROM task_assignees WHERE task_id = ?').all(t.id) as any[];
          for (const row of assignees) {
            createNotification(row.employee_id, `المهمة "${t.title}" اقترب موعد تسليمها!`, t.id);
          }
          if (admin && !assignees.some(r => r.employee_id === admin.id)) {
            createNotification(admin.id, `المهمة "${t.title}" اقترب موعد تسليمها!`, t.id);
          }
          markSent.run(t.id);
        }
      })(tasks);
    }
  }, 60000);

  // Check for repeatable tasks that need to spawn new instances
  setInterval(() => {
    const now = new Date().toISOString();
    const dueRepeatables = db.prepare(
      `SELECT rt.*, t.title, t.description, t.parent_id, t.repeat_cycle, t.repeat_children
       FROM repeatable_tasks rt
       JOIN tasks t ON rt.task_id = t.id
       WHERE rt.next_due_date <= ? AND t.is_repeatable = 1`
    ).all(now) as any[];

    if (dueRepeatables.length > 0) {
      db.transaction((items: any[]) => {
        const admin = db.prepare('SELECT id FROM employees WHERE role = ?').get('admin') as any;

        const insertComment = db.prepare('INSERT INTO task_comments (id, task_id, author_id, content, created_at) VALUES (?, ?, ?, ?, ?)');

        for (const item of items) {
          const snapshotId = uuidv4();
          const newDueDate = getNextDueDate(item.next_due_date, item.repeat_cycle);
          const taskRow = db.prepare('SELECT * FROM tasks WHERE id = ?').get(item.task_id) as any;

          db.prepare(
            'INSERT INTO tasks (id, title, description, status, parent_id, due_date, is_repeatable, repeat_cycle, repeat_children, repeat_parent_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
          ).run(snapshotId, taskRow.title, taskRow.description, taskRow.status, taskRow.parent_id, item.next_due_date, 0, null, 0, item.task_id);

          const assigneeRows = db.prepare('SELECT employee_id FROM task_assignees WHERE task_id = ?').all(item.task_id) as any[];
          const insertAssignee = db.prepare('INSERT OR IGNORE INTO task_assignees (task_id, employee_id) VALUES (?, ?)');
          for (const row of assigneeRows) {
            insertAssignee.run(snapshotId, row.employee_id);
          }

          const comments = db.prepare('SELECT * FROM task_comments WHERE task_id = ?').all(item.task_id) as any[];
          for (const comment of comments) {
            insertComment.run(uuidv4(), snapshotId, comment.author_id, comment.content, comment.created_at);
          }

          if (item.repeat_children) {
            const childTasks = db.prepare('SELECT * FROM tasks WHERE parent_id = ?').all(item.task_id) as any[];
            for (const child of childTasks) {
              const childSnapshotId = uuidv4();
              db.prepare(
                'INSERT INTO tasks (id, title, description, status, parent_id, due_date, is_repeatable, repeat_cycle, repeat_children, repeat_parent_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
              ).run(childSnapshotId, child.title, child.description, child.status, snapshotId, item.next_due_date, 0, null, 0, child.id);

              const childAssignees = db.prepare('SELECT employee_id FROM task_assignees WHERE task_id = ?').all(child.id) as any[];
              for (const row of childAssignees) {
                insertAssignee.run(childSnapshotId, row.employee_id);
              }

              const childComments = db.prepare('SELECT * FROM task_comments WHERE task_id = ?').all(child.id) as any[];
              for (const comment of childComments) {
                insertComment.run(uuidv4(), childSnapshotId, comment.author_id, comment.content, comment.created_at);
              }
            }
          }

          db.prepare('DELETE FROM task_comments WHERE task_id = ?').run(item.task_id);
          const childTasks = db.prepare('SELECT * FROM tasks WHERE parent_id = ?').all(item.task_id) as any[];
          for (const child of childTasks) {
            db.prepare('DELETE FROM task_comments WHERE task_id = ?').run(child.id);
          }

          db.prepare('UPDATE tasks SET status = ?, due_date = ? WHERE id = ?')
            .run('جديدة', newDueDate, item.task_id);

          for (const child of childTasks) {
            db.prepare('UPDATE tasks SET status = ?, due_date = ? WHERE id = ?')
              .run('جديدة', newDueDate, child.id);
          }

          for (const row of assigneeRows) {
            createNotification(row.employee_id, `تم تجديد المهمة المتكررة: ${item.title}`, item.task_id);
          }
          if (admin && !assigneeRows.some(r => r.employee_id === admin.id)) {
            createNotification(admin.id, `تم تجديد المهمة المتكررة: ${item.title}`, item.task_id);
          }

          db.prepare('UPDATE repeatable_tasks SET last_spawned_at = ?, next_due_date = ? WHERE task_id = ?')
            .run(now, newDueDate, item.task_id);
        }
      })(dueRepeatables);
    }
  }, 60000);

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use('/sw.js', express.static(path.join(distPath, 'sw.js'), {
      setHeaders: (res) => {
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Service-Worker-Allowed', '/');
      }
    }));
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
