import React, { useState } from 'react';
import { Employee } from '../types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from './ui/card';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Button } from './ui/button';
import { CloudIcon, LoaderIcon } from 'lucide-react';

interface AuthScreenProps {
  onLogin: (user: Employee) => void;
}

export default function AuthScreen({ onLogin }: AuthScreenProps) {
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showHint, setShowHint] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token })
      });
      const data = await res.json();

      if (data.success) {
        localStorage.setItem('session', JSON.stringify({ token, userId: data.user.id }));
        onLogin(data.user);
      } else {
        setError('الرمز السري غير صحيح');
      }
    } catch {
      setError('حدث خطأ أثناء تسجيل الدخول');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-bl from-background via-background to-secondary/40 p-4">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <div className="flex items-center justify-center size-14 rounded-xl bg-primary/10 mb-4">
            <CloudIcon className="size-7 text-primary" />
          </div> 
        </div>

        <Card>
          <CardHeader className="border-b bg-muted/30">
            <CardTitle className="text-lg">تسجيل الدخول</CardTitle>
            <CardDescription>أدخل الرمز السري الخاص بك للوصول إلى حسابك</CardDescription>
          </CardHeader>
          <CardContent className="pt-6">
            <form onSubmit={handleLogin} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="token">الرمز السري</Label>
                <Input
                  id="token"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="أدخل الرمز هنا..."
                  required
                  className="text-left font-mono"
                  dir="ltr"
                  disabled={loading}
                />
              </div>

              {error && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                  {error}
                </div>
              )}

              <Button type="submit" className="w-full" size="lg" disabled={loading}>
                {loading ? (
                  <>
                    <LoaderIcon className="size-4 animate-spin" />
                    جاري التحقق...
                  </>
                ) : (
                  'دخول'
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
