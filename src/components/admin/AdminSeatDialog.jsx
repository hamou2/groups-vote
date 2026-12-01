import React, { useEffect, useState } from 'react';
import { Crown, Loader2, Unlock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';

export default function AdminSeatDialog({ pollId, onChanged }) {
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      const data = await api.adminPolls('get', { poll_id: pollId });
      if (active && data && data.poll) setDetail(data.poll);
    })();
    return () => {
      active = false;
    };
  }, [pollId]);

  const run = async (seatAction, departmentId) => {
    setBusy(departmentId || 'release');
    setError('');
    const data = await api.adminPolls('adminSeat', {
      poll_id: pollId,
      seat_action: seatAction,
      department_id: departmentId || '',
    });
    if (data && data.error) setError(data.error);
    if (data && data.poll) setDetail(data.poll);
    setBusy('');
    if (onChanged) onChanged();
  };

  if (!detail) return <div className="h-32 animate-pulse rounded-2xl bg-muted" />;

  return (
    <div>
      <p className="rounded-2xl bg-primary/5 px-3 py-2 text-[11px] leading-relaxed text-primary">
        مقعد المسؤول بياخد مكان من سعة القسم، ومش بيظهر للمشاركين غير بعد ما التصويت ينتهي. لو
        اخترت قسم تاني، المقعد بينتقل عليه.
      </p>

      {error ? (
        <p className="mt-2 rounded-xl bg-destructive/10 px-3 py-2 text-[11px] font-bold text-destructive">
          {error}
        </p>
      ) : null}

      <ul className="mt-3 max-h-72 space-y-2 overflow-y-auto">
        {detail.departments.map((department) => {
          const rows = department.reservations || [];
          const participants = rows.filter((row) => !row.is_admin).length;
          const hasSeat = rows.some((row) => row.is_admin);
          const capacity = Number(department.capacity) || 0;
          const canReserve = capacity >= 2 && participants <= capacity - 1;
          const working = busy === department.id;
          return (
            <li key={department.id} className="rounded-2xl border border-border bg-card p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-xs font-extrabold text-primary">
                  {department.icon ? <span className="me-1">{department.icon}</span> : null}
                  {department.name}
                </p>
                <span className="shrink-0 text-[11px] font-bold text-muted-foreground">
                  {participants} / {capacity} مشارك
                </span>
              </div>

              {hasSeat ? (
                <div className="mt-2 flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-bold text-accent">
                    <Crown className="h-3 w-3" />
                    مقعد المسؤول هنا
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="ms-auto rounded-full"
                    disabled={working}
                    onClick={() => run('release', department.id)}
                  >
                    {working ? (
                      <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Unlock className="me-1.5 h-3.5 w-3.5" />
                    )}
                    إلغاء
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="mt-2 w-full rounded-full"
                  disabled={!canReserve || working}
                  onClick={() => run('reserve', department.id)}
                >
                  {working ? (
                    <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Crown className="me-1.5 h-3.5 w-3.5" />
                  )}
                  {capacity < 2
                    ? 'السعة أقل من مقعدين'
                    : canReserve
                      ? 'احجز مقعد المسؤول هنا'
                      : 'القسم اتملى'}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}