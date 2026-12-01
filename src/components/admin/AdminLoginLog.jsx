import React, { useEffect, useState } from 'react';
import { History, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { groupLabel } from '@/lib/groups';
import { formatDateTime } from '@/lib/format';

export default function AdminLoginLog() {
  const [admins, setAdmins] = useState([]);
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    const data = await api.adminAuth('loginLog', {});
    setAdmins((data && data.admins) || []);
    setEntries((data && data.entries) || []);
    setError((data && data.error) || '');
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-3xl border border-border bg-card p-6 text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span className="text-xs font-semibold">بنحمّل سجل الدخول…</span>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-heading text-base font-extrabold text-primary">
          <History className="h-4 w-4 text-accent" />
          سجل تسجيل الدخول
        </h2>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="rounded-full text-[11px] text-muted-foreground"
          onClick={load}
        >
          <RefreshCw className="me-1.5 h-3.5 w-3.5" />
          تحديث
        </Button>
      </div>

      <p className="rounded-2xl bg-secondary/70 px-3 py-2 text-[11px] leading-relaxed font-semibold text-secondary-foreground">
        آخر دخول لحسابك ومكان الدخول والجهاز المستخدم. السجل ده بيظهرلك أنت بس.
      </p>

      {error ? (
        <p className="rounded-xl bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">
          {error}
        </p>
      ) : null}

      <ul className="space-y-2">
        {admins.map((item) => (
          <li
            key={item.id}
            className="rounded-2xl border border-border bg-card p-3 shadow-card"
          >
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-extrabold text-primary" dir="ltr">
                {item.username}
              </p>
              <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold text-secondary-foreground">
                {groupLabel(item.group)}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              آخر دخول: {item.last_login_at ? formatDateTime(item.last_login_at) : 'لسه مسجلش'}
            </p>
            <p className="text-[10px] text-muted-foreground" dir="ltr">
              {[item.last_device, item.last_location]
                .filter(Boolean)
                .join(' · ') || '—'}
            </p>
          </li>
        ))}
      </ul>

      <div className="space-y-2">
        <p className="text-[11px] font-extrabold text-muted-foreground">آخر المحاولات</p>
        {!entries.length ? (
          <div className="rounded-3xl border border-dashed border-border bg-card p-6 text-center">
            <p className="text-xs text-muted-foreground">مفيش عمليات دخول مسجلة بعد.</p>
          </div>
        ) : (
          <ul className="space-y-1.5">
            {entries.slice(0, 25).map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-primary">
                    <span dir="ltr">{item.username || '—'}</span>
                    {item.group ? ` · ${item.group}` : ''}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {formatDateTime(item.at_iso)}
                    {item.note ? ` · ${item.note}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-muted-foreground" dir="ltr">
                    {item.device}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      item.success
                        ? 'bg-success/15 text-success'
                        : 'bg-destructive/10 text-destructive'
                    }`}
                  >
                    {item.success ? 'نجح' : 'فشل'}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}