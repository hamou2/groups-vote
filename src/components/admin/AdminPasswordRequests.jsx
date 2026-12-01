import React, { useEffect, useState } from 'react';
import { Check, ClipboardCheck, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { groupLabel } from '@/lib/groups';
import { formatDateTime } from '@/lib/format';

const STATUS_LABEL = { approved: 'اتوافق عليه', rejected: 'اترفض' };

export default function AdminPasswordRequests() {
  const [pending, setPending] = useState([]);
  const [decided, setDecided] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    const data = await api.adminAuth('passwordRequests', {});
    setPending((data && data.pending) || []);
    setDecided((data && data.decided) || []);
    setError((data && data.error) || '');
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const decide = async (item, approve) => {
    setBusyId(item.id);
    setError('');
    const data = await api.adminAuth('passwordDecision', {
      request_id: item.id,
      approve,
    });
    setBusyId('');
    if (data && data.ok) await load();
    else setError((data && data.error) || 'تعذّر تنفيذ الطلب، جرّب تاني.');
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-3xl border border-border bg-card p-6 text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span className="text-xs font-semibold">بنحمّل طلبات كلمة السر…</span>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-heading text-base font-extrabold text-primary">
          <ClipboardCheck className="h-4 w-4 text-accent" />
          الموافقة على تغيير بيانات الدخول
        </h2>
        <span className="rounded-full bg-secondary px-2.5 py-1 text-[10px] font-bold text-secondary-foreground">
          {pending.length} طلب
        </span>
      </div>

      <p className="rounded-2xl bg-secondary/70 px-3 py-2 text-[11px] leading-relaxed font-semibold text-secondary-foreground">
        كل مسؤول جروب بيبعت طلب تغيير اسم المستخدم أو كلمة السر من تاب «بيانات الدخول»، وأنت اللي
        بتوافق أو ترفض هنا. الموافقة بتطبّق التغيير فورًا، ولو كلمة السر اتغيّرت بتخرج صاحبها من كل
        الأجهزة.
      </p>

      {error ? (
        <p className="rounded-xl bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">
          {error}
        </p>
      ) : null}

      {!pending.length ? (
        <div className="rounded-3xl border border-dashed border-border bg-card p-8 text-center">
          <p className="text-xs text-muted-foreground">مفيش طلبات مستنية دلوقتي.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {pending.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-card"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-extrabold text-primary" dir="ltr">
                  {item.username}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {groupLabel(item.group)} · اتبعت في {formatDateTime(item.requested_at)}
                </p>
                <p className="text-[10px] font-semibold text-primary">
                  {item.new_username ? `اسم المستخدم الجديد: ${item.new_username}` : ''}
                  {item.new_username && item.password_change ? ' · ' : ''}
                  {item.password_change ? 'كلمة سر جديدة' : ''}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  className="rounded-full"
                  disabled={busyId === item.id}
                  onClick={() => decide(item, true)}
                >
                  {busyId === item.id ? (
                    <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="me-1.5 h-3.5 w-3.5" />
                  )}
                  موافقة
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="rounded-full border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  disabled={busyId === item.id}
                  onClick={() => decide(item, false)}
                >
                  <X className="me-1.5 h-3.5 w-3.5" />
                  رفض
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {decided.length ? (
        <div className="space-y-2">
          <p className="text-[11px] font-extrabold text-muted-foreground">آخر الطلبات المحسومة</p>
          <ul className="space-y-2">
            {decided.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-primary" dir="ltr">
                    {item.username}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {groupLabel(item.group)} · {formatDateTime(item.decided_at)}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {item.new_username ? `اسم مستخدم: ${item.new_username}` : ''}
                    {item.new_username && item.password_change ? ' · ' : ''}
                    {item.password_change ? 'كلمة سر' : ''}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold ${
                    item.status === 'approved'
                      ? 'bg-success/15 text-success'
                      : 'bg-destructive/10 text-destructive'
                  }`}
                >
                  {STATUS_LABEL[item.status] || item.status}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}