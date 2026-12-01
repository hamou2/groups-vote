import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Loader2, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { GROUPS } from '@/lib/groups';
import { cn } from '@/lib/utils';

export default function AdminLoginForm({ onSuccess }) {
  const [group, setGroup] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [setupNotice, setSetupNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .adminAuth('status', {})
      .then((data) => {
        if (!active) return;
        if (data && data.seeded === false) {
          setSetupNotice('لم يتم تجهيز حساب المسؤول على السيرفر بعد.');
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (!group) {
      setError('اختار المجموعة اللي أنت مسؤول عنها.');
      return;
    }
    setBusy(true);
    try {
      const data = await api.adminAuth('login', { group, username, password });
      if (data && data.token) {
        setPassword('');
        if (onSuccess) onSuccess(data);
      } else {
        setError((data && data.error) || 'اسم المستخدم أو كلمة المرور غير صحيحة.');
      }
    } catch (err) {
      setError('تعذّر الاتصال بالسيرفر، حاول تاني.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="space-y-1.5">
        <Label>اختار مجموعتك</Label>
        <div className="grid grid-cols-4 gap-1.5">
          {GROUPS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => {
                setGroup(item);
                setError('');
              }}
              aria-pressed={group === item}
              className={cn(
                'rounded-xl border px-1 py-2 text-xs font-bold transition',
                group === item
                  ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                  : 'border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-primary'
              )}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="admin-username">اسم المستخدم</Label>
        <Input
          id="admin-username"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          autoComplete="username"
          dir="ltr"
          required
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="admin-password">كلمة المرور</Label>
        <div className="relative">
          <Input
            id="admin-password"
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            dir="ltr"
            className="pe-10"
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
            className="absolute inset-y-0 end-0 grid w-10 place-items-center text-muted-foreground transition hover:text-primary"
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {setupNotice ? (
        <p className="rounded-xl bg-warning/15 px-3 py-2 text-xs font-semibold text-warning">
          {setupNotice} راجع إعدادات السيرفر (Secrets) أولاً.
        </p>
      ) : null}

      {error ? (
        <p className="rounded-xl bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">
          {error}
        </p>
      ) : null}

      <Button type="submit" className="w-full rounded-full" disabled={busy}>
        {busy ? (
          <Loader2 className="me-1.5 h-4 w-4 animate-spin" />
        ) : (
          <Lock className="me-1.5 h-4 w-4" />
        )}
        تسجيل الدخول
      </Button>
    </form>
  );
}