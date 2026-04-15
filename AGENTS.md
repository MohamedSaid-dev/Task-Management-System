# AGENTS.md — Task Management System

Full-stack task management app with React frontend, Express backend, SQLite database.

## Architecture

- **Frontend**: React 19 + Vite + Tailwind 4 + shadcn/ui (base-nova style, RTL Arabic UI)
- **Backend**: Express server in `server.ts` (tsx runtime, no separate build step)
- **Database**: SQLite via better-sqlite3 (`data.db` file, auto-created)
- **Real-time**: SSE endpoints for notifications + comments

## Entry Points

| File | Purpose |
|------|---------|
| `server.ts` | Express server + API routes + DB initialization |
| `src/main.tsx` | React entry |
| `src/App.tsx` | Root component (auth routing + layout) |

## Development Commands

```bash
npm run dev      # Start dev server (http://localhost:3000)
npm run build    # Vite build → dist/
npm run start    # Production: NODE_ENV=production tsx server.ts
npm run lint     # tsc --noEmit (no eslint configured)
```

## Environment Variables

```bash
PORT=3000              # Server port
DATABASE_PATH=data.db  # SQLite file path
DISABLE_HMR=true       # Disable Vite HMR (used by AI agent environments)
```

## Authentication

- **Default admin token**: `admin-secret-token`
- Token-based auth via `/api/auth/login`
- No JWT/session cookies — tokens stored in localStorage

## Database Schema

Tables auto-created on startup (see `server.ts` lines 60-133):
- `employees` (id, name, role, magic_token)
- `tasks` (parent_id for subtasks, is_repeatable, repeat_cycle)
- `task_assignees` (many-to-many)
- `task_comments`
- `notifications`
- `push_subscriptions` (Web Push)
- `repeatable_tasks` (for recurring task logic)

## Key Code Locations

| Feature | Location |
|---------|----------|
| API Routes | `server.ts` (lines 167-538) |
| Recurring tasks | `server.ts` lines 566-618 (setInterval loop) |
| Due date notifications | `server.ts` lines 541-563 (runs every 60s) |
| UI Components | `src/components/` |
| Shared utils | `src/lib/utils.ts`, `lib/utils.ts` |
| Path alias | `@/` maps to `src/` |

## Important Notes

- **RTL UI**: Arabic interface; avoid LTR assumptions in CSS
- **HMR**: vite.config.ts checks `DISABLE_HMR` env var — don't modify this logic
- **Database migrations**: Schema updates handled via `try/catch` ALTER statements in `server.ts` (lines 120-124)
- **SQLite**: better-sqlite3 requires native compilation; Docker image installs python3/make/g++ for this
- **Web Push**: VAPID keys auto-generated on server start (not persisted)
- **No tests**: Project has no test framework configured

## Docker

```bash
docker build -t task-management .
docker run -p 3000:3000 -v ./data.db:/app/data.db task-management
```

## API Quick Reference

- `POST /api/auth/login` — Auth with token
- `GET/POST /api/tasks` — CRUD
- `PUT /api/tasks/:id/status` — Update status
- `GET /api/notifications/stream?userId=xxx` — SSE notifications
- `GET /api/tasks/:id/comments/stream` — SSE comments
