<p align="center">
  <img src="public/hero-screenshot.png" alt="Task Management System" width="60%" />
</p>

<div align="center">
  <h1>نظام إدارة المهام</h1>
  <p><strong>Task Management System</strong></p>
  
  <p>
    <a href="#-features">Features</a> •
    <a href="#-quick-start">Quick Start</a> •
    <a href="#-docker">Docker</a> •
    <a href="#-api">API</a>
  </p>
  
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" />
  <img src="https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white" />
  <img src="https://img.shields.io/badge/Node.js-20+-339933?logo=node.js&logoColor=white" />
  <img src="https://img.shields.io/badge/Tailwind-4.x-06B6D4?logo=tailwindcss&logoColor=white" />
  <img src="https://img.shields.io/badge/Docker-Ready-2496ED?logo=docker&logoColor=white" />
</div>

---

## ✨ Features

<table align="center">
  <tr>
    <td align="center">🔐<br><b>Authentication</b><br>نظام تسجيل دخول آمن</td>
    <td align="center">📋<br><b>Task Management</b><br>إنشاء، تعديل، حذف</td>
    <td align="center">🔄<br><b>Recurring Tasks</b><br>يومي، أسبوعي، شهري</td>
  </tr>
  <tr>
    <td align="center">👥<br><b>Multi-assignee</b><br>تعيين لموظفين متعددين</td>
    <td align="center">🔔<br><b>Real-time Notifications</b><br>SSE + Web Push</td>
    <td align="center">💬<br><b>Comments</b><br>نقاش على المهام</td>
  </tr>
  <tr>
    <td align="center">🤖<br><b>n8n + Telegram</b><br>تكامل تلقائي</td>
    <td align="center">🎨<br><b>Modern RTL UI</b><br>واجهة عربية حديثة</td>
    <td align="center">🐳<br><b>Docker Support</b><br>تشغيل سريع</td>
  </tr>
</table>

## 🚀 Quick Start

<div dir="ltr">

```bash
# Install dependencies
npm install

# Run in development mode
npm run dev

# Open the application
# http://localhost:3000
```

</div>

**Default Login:**
- Token: `admin-secret-token`

## 🐳 Docker

<div dir="ltr">

```bash
# Build the image
docker build -t task-management .

# Run the container
docker run -p 3000:3000 -v ./data.db:/app/data.db task-management
```

</div>

## 🛠️ Tech Stack

<div align="center">
  <img src="https://skillicons.dev/icons?i=react,typescript,nodejs,express,tailwind,docker,sqlite" />
</div>

### Frontend
- React 19 + Vite
- Tailwind CSS + Shadcn/ui
- Framer Motion

### Backend
- Node.js + Express
- SQLite (better-sqlite3)
- TypeScript
- Web Push + SSE

### Integrations
- n8n workflow automation
- Telegram Bot

## 📡 API

<div dir="ltr">

| Endpoint | Description |
|----------|-------------|
| `POST /api/auth/login` | Authentication |
| `GET /api/tasks` | List all tasks |
| `POST /api/tasks` | Create task |
| `PUT /api/tasks/:id` | Update task |
| `DELETE /api/tasks/:id` | Delete task |
| `GET /api/notifications/stream` | Real-time notifications (SSE) |
| `GET /api/employees` | List employees |

</div>

## 📜 Available Commands

<div dir="ltr">

| Command | Description |
|---------|-------------|
| `npm run dev` | Development mode |
| `npm run build` | Production build |
| `npm run start` | Production server |
| `npm run lint` | TypeScript check |

</div>

## ⚙️ Environment Variables

<div dir="ltr">

```env
PORT=3000
DATABASE_PATH=data.db
```

</div>

---

<div align="center">
  <p>Built with ❤️ for efficient task management</p>
  <p>completely vibe coded by glm 5.1 + minimax m2.7</p>
</div>
