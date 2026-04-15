import { useState, useEffect, useRef, useCallback } from 'react';
import { Employee } from './types';
import AuthScreen from './components/AuthScreen';
import AdminDashboard from './components/AdminDashboard';
import EmployeeDashboard from './components/EmployeeDashboard';
import Notifications from './components/Notifications';
import { Button } from './components/ui/button';
import { ToastProvider } from './components/Toast';
import { CloudIcon, LogOutIcon, UsersIcon, ListTodoIcon, UserIcon, SettingsIcon, MenuIcon, XIcon } from 'lucide-react';
import InstallPrompt from './components/InstallPrompt';
import Settings from './components/Settings';
import ThemeToggle from './components/ThemeToggle';

type AdminPage = 'tasks' | 'employees' | 'settings';

interface Session {
  token: string;
  userId: string;
}

function getSession(): Session | null {
  try {
    const raw = localStorage.getItem('session');
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function setSession(token: string, userId: string) {
  localStorage.setItem('session', JSON.stringify({ token, userId }));
}

function clearSession() {
  localStorage.removeItem('session');
}

export default function App() {
  const [user, setUser] = useState<Employee | null>(null);
  const [loading, setLoading] = useState(true);
  const [adminPage, setAdminPage] = useState<AdminPage>('tasks');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mountedRef = useRef(true);

  const authenticate = useCallback(async (token: string, persist: boolean, userId?: string) => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token })
      });
      const data = await res.json();

      if (!mountedRef.current) return;

      if (data.success) {
        if (userId && data.user.id !== userId) {
          clearSession();
          return;
        }
        setUser(data.user);
        window.dispatchEvent(new CustomEvent('login-success', { detail: data.user.id }));
        if (persist) {
          setSession(token, data.user.id);
        }
      } else if (persist) {
        clearSession();
      }
    } catch {
      if (!mountedRef.current) return;
      if (persist) clearSession();
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    const params = new URLSearchParams(window.location.search);
    const urlToken = params.get('token');
    const taskParam = params.get('task');
    const session = getSession();

    if (taskParam) {
      window.history.replaceState({}, document.title, window.location.pathname);
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent('open-task', { detail: taskParam }));
      }, 500);
    }

    if (urlToken) {
      window.history.replaceState({}, document.title, window.location.pathname);
      authenticate(urlToken, true).finally(() => {
        if (mountedRef.current) setLoading(false);
      });
    } else if (session) {
      authenticate(session.token, true, session.userId).finally(() => {
        if (mountedRef.current) setLoading(false);
      });
    } else {
      setLoading(false);
    }

    return () => {
      mountedRef.current = false;
    };
  }, [authenticate]);

  const handleLogin = useCallback((loggedInUser: Employee) => {
    const session = getSession();
    if (session && session.userId !== loggedInUser.id) {
      return;
    }
    setUser(loggedInUser);
    window.dispatchEvent(new CustomEvent('login-success', { detail: loggedInUser.id }));
  }, []);

  const handleLogout = useCallback(() => {
    setUser(null);
    clearSession();
  }, []);

  useEffect(() => {
    const refreshUser = async () => {
      const session = getSession();
      if (session) {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: session.token })
        });
        const data = await res.json();
        if (data.success) setUser(data.user);
      }
    };
    window.addEventListener('settings-changed', refreshUser);
    return () => window.removeEventListener('settings-changed', refreshUser);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex items-center gap-3 text-muted-foreground">
          <CloudIcon className="size-5 animate-pulse" />
          <span className="text-sm">جاري التحميل...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <ToastProvider>
        <AuthScreen onLogin={handleLogin} />
      </ToastProvider>
    );
  }

  const isAdmin = user.role === 'admin';

  return (
    <ToastProvider>
      <div className="min-h-screen bg-background text-foreground flex flex-col">
        <header className="sticky top-0 z-40 border-b bg-card/95 backdrop-blur-sm">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex h-14 items-center justify-between">
              <div className="flex items-center gap-6">
                <div className="flex items-center gap-2.5">
                  <div className="flex items-center justify-center size-8 rounded-lg bg-primary/10">
                    <CloudIcon className="size-4 text-primary" />
                  </div>
                </div>

                {isAdmin && (
                  <>
                    {/* Desktop Navigation */}
                    <nav className="hidden sm:flex items-center gap-1">
                      <button
                        onClick={() => {
                          setAdminPage('tasks');
                          setMobileMenuOpen(false);
                        }}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                          adminPage === 'tasks'
                            ? 'bg-primary/10 text-primary'
                            : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                        }`}
                      >
                        <ListTodoIcon className="size-4" />
                        المهام
                      </button>
                      <button
                        onClick={() => {
                          setAdminPage('employees');
                          setMobileMenuOpen(false);
                        }}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                          adminPage === 'employees'
                            ? 'bg-primary/10 text-primary'
                            : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                        }`}
                      >
                        <UsersIcon className="size-4" />
                        الموظفين
                      </button>
                      <button
                        onClick={() => {
                          setAdminPage('settings');
                          setMobileMenuOpen(false);
                        }}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                          adminPage === 'settings'
                            ? 'bg-primary/10 text-primary'
                            : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                        }`}
                      >
                        <SettingsIcon className="size-4" />
                        الإعدادات
                      </button>
                    </nav>

                    {/* Mobile Menu Button */}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="sm:hidden h-10 w-10"
                      onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                    >
                      {mobileMenuOpen ? (
                        <XIcon className="size-5" />
                      ) : (
                        <MenuIcon className="size-5" />
                      )}
                    </Button>
                  </>
                )}
              </div>

              <div className="flex items-center gap-3">
                <ThemeToggle />
                <Notifications userId={user.id} />
                <div className="h-5 w-px bg-border" />
                <div className="flex items-center gap-2.5">
                  <div className="flex items-center justify-center size-8 rounded-full bg-primary/10 text-primary">
                    <UserIcon className="size-4" />
                  </div>
                  <span className="text-sm text-foreground font-medium hidden sm:block">{user.name}</span>
                </div>
                <Button variant="ghost" size="icon" className="h-10 w-10" onClick={handleLogout} title="تسجيل الخروج">
                  <LogOutIcon className="size-5 text-muted-foreground" />
                </Button>
              </div>
            </div>
          </div>

          {/* Mobile Menu Overlay */}
          {mobileMenuOpen && (
            <div
              className="fixed inset-0 bg-black/50 z-40 sm:hidden"
              onClick={() => setMobileMenuOpen(false)}
            />
          )}

          {/* Mobile Slide Menu */}
          {mobileMenuOpen && (
            <div className="absolute top-full left-0 right-0 bg-card border-b z-50 sm:hidden shadow-lg">
              <nav className="flex flex-col p-4 gap-2">
                <button
                  onClick={() => {
                    setAdminPage('tasks');
                    setMobileMenuOpen(false);
                  }}
                  className={`flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
                    adminPage === 'tasks'
                      ? 'bg-primary/10 text-primary'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                  }`}
                >
                  <ListTodoIcon className="size-5" />
                  المهام
                </button>
                <button
                  onClick={() => {
                    setAdminPage('employees');
                    setMobileMenuOpen(false);
                  }}
                  className={`flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
                    adminPage === 'employees'
                      ? 'bg-primary/10 text-primary'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                  }`}
                >
                  <UsersIcon className="size-5" />
                  الموظفين
                </button>
                <button
                  onClick={() => {
                    setAdminPage('settings');
                    setMobileMenuOpen(false);
                  }}
                  className={`flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
                    adminPage === 'settings'
                      ? 'bg-primary/10 text-primary'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                  }`}
                >
                  <SettingsIcon className="size-5" />
                  الإعدادات
                </button>
              </nav>
            </div>
          )}
        </header>

        <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6">
          {isAdmin ? (
            adminPage === 'settings' ? (
              <Settings />
            ) : (
              <AdminDashboard page={adminPage} currentUser={user} />
            )
          ) : (
            <EmployeeDashboard user={user} />
          )}
        </main>
        <InstallPrompt />
      </div>
    </ToastProvider>
  );
}
