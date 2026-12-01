import React, { useEffect, useState } from 'react';
import { Clock, KeyRound, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';

const STATUS_LABEL = {
  pending: 'مستني الموافقة',
  approved: 'تمت الموافقة',
  rejected: 'مرفوض',
};

const STATUS_STYLE = {
  pending: 'bg-warning/15 text-warning',
  approved: 'bg-success/15 text-success',
  rejected: 'bg-destructive/10 text-destructive',
};

export default function AdminPasswordCard() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [username, setUsername] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const data = await api.adminAuth('passwordStatus', {});
    setRequests((data && data.requests) || []);
    if (data && data.username) {
      setUsername(data.username);
      setNewUsername((value) => value || data.username);
    }
    if (data && data.error) setError(data.error);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const pending = requests.find((item) => item.status === 'pending');
  const history = requests.filter((item) => item.status !== 'pending');

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setNotice('');
    const wantedUsername = newUsername.trim();
    const usernameChanged = Boolean(wantedUsername) && wantedUsername !== username;
    const passwordChanged = Boolean(next || confirm);
    if (!usernameChanged && !passwordChanged) {
      setError('غيّر اسم المستخدم أو كلمة السر الأول.');
      return;
    }
    if (usernameChanged) {
      if (wantedUsername.length < 3 || wantedUsername.length > 24) {
        setError('اسم المستخدم لازم يكون من 3 لـ 24 حرف.');
        return;
      }
      if (!/^[A-Za-z0-9._-]+$/.test(wantedUsername)) {
        setError('اسم المستخدم بالإنجليزي والأرقام بس، ومن غير مسافات.');
        return;
      }
    }
    if (passwordChanged) {
      if (next.length < 6) {
        setError('كلمة المرور الجديدة لازم تكون 6 حروف أو أرقام على الأقل.');
        return;
      }
      if (next !== confirm) {
        setError('تأكيد كلمة المرور مش مطابق للجديدة.');
        return;
      }
    }
    setBusy(true);
    const data = await api.adminAuth('passwordRequest', {
      current_password: current,
      new_password: next,
      new_username: usernameChanged ? wantedUsername : '',
    });
    setBusy(false);
    if (data && data.requested) {
      setCurrent('');
      setNext('');
      setConfirm('');
      setNotice('تم إرسال الطلب، ومستني موافقة مسؤول مجموعة 3B.');
      await load();
    } else {
      setError((data && data.error) || 'تعذّر إرسال الطلب، جرّب تاني.');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-3xl border border-border bg-card p-6 text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span className="text-xs font-semibold">بنحمّل بيانات الدخول…</span>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <h2 className="flex items-center gap-2 font-heading text-base font-extrabold text-primary">
        <KeyRound className="h-4 w-4 text-accent" />
        تغيير اسم المستخدم وكلمة السر
      </h2>

      <p className="rounded-2xl bg-secondary/70 px-3 py-2 text-[11px] leading-relaxed font-semibold text-secondary-foreground">
        اسم المستخدم وكلمة السر مابيتغيّروش على طول: بتبعت طلب لمسؤول مجموعة 3B، وبعد موافقته بيتنفذ.
        تقدر تغيّر واحد منهم أو الاتنين مع بعض.
      </p>

      {error ? (
        <p className="rounded-xl bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">
          {error}
        </p>
      ) : null}

      {notice ? (
        <p className="rounded-xl bg-success/15 px-3 py-2 text-xs font-semibold text-success">
          {notice}
        </p>
      ) : null}

      {pending ? (
        <div className="rounded-2xl border border-warning/40 bg-warning/10 p-4">
          <p className="flex items-center gap-1.5 text-xs font-extrabold text-warning">
            <Clock className="h-3.5 w-3.5" />
            طلبك مستني موافقة مسؤول 3B
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            اتبعت في {formatDateTime(pending.requested_at)}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-primary">
            {pending.new_username ? `اسم المستخدم الجديد: ${pending.new_username}` : ''}
            {pending.new_username && pending.password_change ? ' · ' : ''}
            {pending.password_change ? 'كلمة سر جديدة' : ''}
          </p>
        </div>
      ) : (
        <form
          onSubmit={submit}
          className="space-y-3 rounded-3xl border border-border bg-card p-4 shadow-card"
        >
          <div className="space-y-1.5">
            <Label htmlFor="pw-username">اسم المستخدم</Label>
            <Input
              id="pw-username"
              dir="ltr"
              value={newUsername}
              onChange={(event) => setNewUsername(event.target.value)}
              autoComplete="username"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pw-current">كلمة المرور الحالية</Label>
            <Input
              id="pw-current"
              type="password"
              dir="ltr"
              value={current}
              onChange={(event) => setCurrent(event.target.value)}
              autoComplete="current-password"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pw-new">كلمة المرور الجديدة (لو عايز تغيّرها)</Label>
            <Input
              id="pw-new"
              type="password"
              dir="ltr"
              value={next}
              onChange={(event) => setNext(event.target.value)}
              autoComplete="new-password"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pw-confirm">تأكيد كلمة المرور الجديدة</Label>
            <Input
              id="pw-confirm"
              type="password"
              dir="ltr"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              autoComplete="new-password"
            />
          </div>
          <Button type="submit" className="w-full rounded-full" disabled={busy}>
            {busy ? <Loader2 className="me-1.5 h-4 w-4 animate-spin" /> : null}
            إرسال طلب التغيير
          </Button>
        </form>
      )}

      {history.length ? (
        <ul className="space-y-2">
          {history.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card p-3"
            >
              <div className="min-w-0">
                <p className="text-xs font-bold text-primary">
                  طلب في {formatDateTime(item.requested_at)}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {item.new_username ? `اسم مستخدم: ${item.new_username}` : ''}
                  {item.new_username && item.password_change ? ' · ' : ''}
                  {item.password_change ? 'كلمة سر' : ''}
                </p>
                {item.decided_at ? (
                  <p className="text-[10px] text-muted-foreground">
                    اتحسم في {formatDateTime(item.decided_at)}
                    {item.decided_by ? ` — بواسطة ${item.decided_by}` : ''}
                  </p>
                ) : null}
              </div>
              <span
                className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold ${
                  STATUS_STYLE[item.status] || 'bg-secondary text-secondary-foreground'
                }`}
              >
                {STATUS_LABEL[item.status] || item.status}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}