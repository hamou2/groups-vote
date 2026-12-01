import React from 'react';
import { CheckCircle2, Loader2, Lock } from 'lucide-react';
import ParticipantRow from '@/components/vote/ParticipantRow';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

function buttonLabel({ hidden, full, active, isMine, myDepartmentName, pollStatus }) {
  if (isMine) return 'قسمك ✓';
  if (myDepartmentName) {
    if (active && !full && !hidden) return 'غيّر قسمك للقسم ده';
    return `أنت حجزت بالفعل قسم ${myDepartmentName}`;
  }
  if (hidden) return 'التفاصيل تظهر عند بداية التصويت';
  if (full) return 'القسم اتملى، شوف غيره.';
  if (!active) {
    if (pollStatus === 'scheduled') return 'التصويت مقفول، يفتح في الموعد.';
    if (pollStatus === 'completed') return 'تم الانتهاء من التصويت.';
    return 'انتهى وقت التصويت.';
  }
  return 'اختار القسم ده';
}

export default function DepartmentCard({
  department,
  pollStatus,
  myDepartmentName,
  isMine,
  onReserve,
  reserving,
  timezone,
}) {
  const hidden =
    department.capacity === null || department.capacity === undefined || department.detailsHidden;
  const capacity = Number(department.capacity) || 0;
  const reserved = Number(department.reserved_count) || 0;
  const remaining = Number(department.remaining) || 0;
  const percent = capacity ? Math.min(100, Math.round((reserved / capacity) * 100)) : 0;
  const full = Boolean(department.is_full);
  const active = pollStatus === 'active';
  const canReserve = active && !full && !isMine && !hidden && !reserving;

  return (
    <article
      className={cn(
        'flex flex-col rounded-3xl border bg-card p-4 shadow-card transition',
        isMine ? 'border-accent ring-2 ring-accent/25' : 'border-border'
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-heading text-base font-extrabold leading-snug text-primary">
            {department.icon ? <span className="me-1">{department.icon}</span> : null}
            {department.name}
          </h3>
          {department.description ? (
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              {department.description}
            </p>
          ) : null}
        </div>
        {isMine ? (
          <span className="shrink-0 rounded-full bg-accent/15 px-2 py-1 text-[10px] font-bold text-accent">
            قسمك
          </span>
        ) : null}
      </div>

      {!hidden ? (
        <>
          <div className="mt-3 flex items-center justify-between text-xs font-bold">
            <span className="text-foreground">
              الأماكن: {reserved} / {capacity}
            </span>
            <span className={full ? 'text-muted-foreground' : 'text-accent'}>
              المتبقي: {remaining}
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                'h-full rounded-full transition-all',
                full ? 'bg-muted-foreground/50' : 'bg-accent'
              )}
              style={{ width: `${percent}%` }}
            />
          </div>
        </>
      ) : null}

      <ul className="mt-3 max-h-48 space-y-0.5 overflow-y-auto">
        {department.reservations && department.reservations.length ? (
          department.reservations.map((reservation) => (
            <ParticipantRow
              key={reservation.id}
              reservation={reservation}
              timezone={timezone}
            />
          ))
        ) : (
          <li className="rounded-xl bg-muted/60 px-3 py-2 text-center text-[11px] text-muted-foreground">
            {hidden ? 'أسماء الحاجزين تظهر عند بداية التصويت.' : 'لسه مفيش حجوزات في القسم ده.'}
          </li>
        )}
      </ul>

      <Button
        type="button"
        onClick={() => onReserve(department)}
        disabled={!canReserve}
        variant={isMine ? 'secondary' : 'default'}
        className="mt-3 w-full rounded-full"
      >
        {reserving ? (
          <Loader2 className="me-1.5 h-4 w-4 animate-spin" />
        ) : isMine ? (
          <CheckCircle2 className="me-1.5 h-4 w-4" />
        ) : !active ? (
          <Lock className="me-1.5 h-4 w-4" />
        ) : null}
        {buttonLabel({
          hidden,
          full,
          active,
          isMine,
          myDepartmentName,
          pollStatus,
        })}
      </Button>
    </article>
  );
}