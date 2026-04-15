import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Button } from './ui/button';
import ConfirmDialog from './ConfirmDialog';
import { useToast } from './Toast';
import {
  SettingsIcon,
  SaveIcon,
  TrashIcon,
  AlertTriangleIcon,
  KeyIcon,
  UserIcon,
  RefreshCcwIcon,
} from 'lucide-react';

export default function Settings() {
  const [adminName, setAdminName] = useState('');
  const [adminToken, setAdminToken] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [savingToken, setSavingToken] = useState(false);
  const [showClearDb, setShowClearDb] = useState(false);
  const [clearing, setClearing] = useState(false);

  const { toast } = useToast();

  useEffect(() => {
    fetch('/api/settings/admin')
      .then(res => res.json())
      .then(data => {
        setAdminName(data.name);
        setAdminToken(data.token);
        setNameInput(data.name);
        setTokenInput(data.token);
      });
  }, []);

  const handleSaveName = async () => {
    if (!nameInput.trim()) return;
    setSavingName(true);
    const res = await fetch('/api/settings/admin', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: nameInput.trim() }),
    });
    if (res.ok) {
      const data = await res.json();
      setAdminName(data.name);
      toast('تم تغيير اسم المدير بنجاح');
      window.dispatchEvent(new CustomEvent('settings-changed'));
    }
    setSavingName(false);
  };

  const handleSaveToken = async () => {
    if (!tokenInput.trim()) return;
    setSavingToken(true);
    const res = await fetch('/api/settings/admin', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: tokenInput.trim() }),
    });
    if (res.ok) {
      const data = await res.json();
      setAdminToken(data.token);
      toast('تم تغيير رمز الدخول بنجاح');
      window.dispatchEvent(new CustomEvent('settings-changed'));
    }
    setSavingToken(false);
  };

  const handleClearDb = async () => {
    setClearing(true);
    const res = await fetch('/api/settings/clear-db', { method: 'DELETE' });
    if (res.ok) {
      toast('تم مسح جميع البيانات بنجاح');
    }
    setClearing(false);
    setShowClearDb(false);
  };

  const generateToken = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < 32; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setTokenInput(result);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="flex items-center justify-center size-10 rounded-lg bg-primary/10">
          <SettingsIcon className="size-5 text-primary" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-foreground">الإعدادات</h2>
          <p className="text-sm text-muted-foreground">إعدادات النظام والحساب</p>
        </div>
      </div>

      <Card>
        <CardHeader className="border-b bg-muted/30">
          <CardTitle className="text-base flex items-center gap-2">
            <UserIcon className="size-4" />
            اسم المدير
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-5">
           <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
             <div className="flex-1 space-y-2">
               <Label>الاسم الحالي</Label>
               <Input
                 value={nameInput}
                 onChange={e => setNameInput(e.target.value)}
                 placeholder="أدخل اسم المدير"
                 className="h-10"
               />
             </div>
             <Button
               onClick={handleSaveName}
               disabled={savingName || !nameInput.trim() || nameInput === adminName}
               className="h-10 w-full sm:w-auto"
             >
               <SaveIcon className="size-4" />
               {savingName ? 'جاري الحفظ...' : 'حفظ'}
             </Button>
           </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b bg-muted/30">
          <CardTitle className="text-base flex items-center gap-2">
            <KeyIcon className="size-4" />
            رمز الدخول
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-5">
          <div className="space-y-4">
             <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
               <div className="flex-1 space-y-2">
                 <Label>رمز الدخول الحالي</Label>
                 <Input
                   value={tokenInput}
                   onChange={e => setTokenInput(e.target.value)}
                   placeholder="أدخل رمز الدخول الجديد"
                   dir="ltr"
                   className="font-mono text-sm h-10"
                 />
               </div>
               <div className="flex gap-3">
                 <Button
                   variant="outline"
                   onClick={generateToken}
                   title="توليد رمز عشوائي"
                   className="h-10 w-10 flex-1 sm:flex-none"
                 >
                   <RefreshCcwIcon className="size-4" />
                 </Button>
                 <Button
                   onClick={handleSaveToken}
                   disabled={savingToken || !tokenInput.trim() || tokenInput === adminToken}
                   className="h-10 flex-1 sm:flex-none"
                 >
                   <SaveIcon className="size-4" />
                   {savingToken ? 'جاري الحفظ...' : 'حفظ'}
                 </Button>
               </div>
             </div>
            <p className="text-xs text-muted-foreground">
              تنبيه: تغيير رمز الدخول سيؤدي إلى تسجيل خروجك. احفظ الرمز الجديد قبل الخروج.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card className="border-red-200 dark:border-red-900/50">
        <CardHeader className="border-b bg-red-50 dark:bg-red-900/20 rounded-t-lg">
          <CardTitle className="text-base flex items-center gap-2 text-red-700 dark:text-red-400">
            <AlertTriangleIcon className="size-4" />
            منطقة الخطر
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-5">
           <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
             <div className="flex-1">
               <p className="text-sm font-medium text-foreground">مسح جميع البيانات</p>
               <p className="text-xs text-muted-foreground mt-1">
                 سيتم حذف جميع المهام والإشعارات والموظفين. لا يمكن التراجع عن هذا الإجراء.
               </p>
             </div>
             <Button
               variant="destructive"
               onClick={() => setShowClearDb(true)}
               className="h-10 w-full sm:w-auto"
             >
               <TrashIcon className="size-4" />
               مسح البيانات
             </Button>
           </div>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={showClearDb}
        onOpenChange={setShowClearDb}
        title="تأكيد مسح جميع البيانات"
        description="هل أنت متأكد؟ سيتم حذف جميع المهام والموظفين والإشعارات نهائياً. لن يتم حذف حساب المدير."
        confirmLabel="مسح جميع البيانات"
        variant="destructive"
        onConfirm={handleClearDb}
      />
    </div>
  );
}
