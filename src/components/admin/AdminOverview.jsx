import React from 'react';
import { CalendarClock, ListChecks, Users } from 'lucide-react';
import ParticipantAvatar from '@/components/ParticipantAvatar';
import AdminRegistrationCard from '@/components/admin/AdminRegistrationCard';
import GroupCodeCard from '@/components/admin/GroupCodeCard';
import { formatClock, formatDateTime, monthYearLabel } from '@/lib/format';
import { statusLabel } from '@/lib/pollStatus';
import { cn } from '@/lib/utils';

function Stat({ label, value, tone = 'primary' }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-3 shadow-card">
      <p className="text-[10px] font-bold text-muted-foreground">{label}</p>
      <p
        className={cn(
          'mt-1 font-display text-2xl font-extrabold',
          tone === 'accent' ? 'text-accent' : 'text-primary'
        )}
      >
        {value}
      </p>
    </div>
  );
}

export default function AdminOverview({
  data,
  loading,
  onCreatePoll,
  onOpenPolls,
  onToggleRegistration,
  registrationBusy,
  onChangeCode,
  codeBusy,
}) {
  if (loading && !data) {
    return <div className="h-40 animate-pulse rounded-3xl bg-muted" />;
  }

  const current = data && data.current;
  const fullDepartments = current
    ? current.departments.filter((department) => department.is_full).length
    : 0;

  return (
    <div className="space-y-4">
      <AdminRegistrationCard
        open={data ? data.registration_open !== false : true}
        group={(data && data.group) || ''}
        busy={registrationBusy}
        onToggle={onToggleRegistration}
      />

      <GroupCodeCard
        group={(data && data.group) || ''}
        code={(data && data.join_code) || ''}
        busy={codeBusy}
        onChange={onChangeCode}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="المشاركون المسجلون" value={(data && data.participants_count) || 0} />
        <Stat
          label="إجمالي المقاعد"
          value={current ? current.total_capacity : 0}
          tone="accent"
        />
        <Stat label="المحجوز" value={current ? current.total_reserved : 0} />
        <Stat label="المتبقي" value={current ? current.remaining : 0} tone="accent" />
      </div>

      <div className="rounded-3xl border border-border bg-card p-4 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-sm font-extrabold text-primary">التصويت الحالي</h2>
          <span className="rounded-full bg-secondary px-2.5 py-1 text-[10px] font-bold text-secondary-foreground">
            {current ? statusLabel(current.status) : 'مفيش تصويت'}
          </span>
        </div>

        {current ? (
          <div className="mt-3 space-y-2">
            <p className="text-base font-extrabold text-foreground">{current.title}</p>
            <p className="text-[11px] font-semibold text-muted-foreground">
              {monthYearLabel(current.month, current.year)} · {current.timezone}
            </p>
            <div className="grid gap-1.5 text-[11px] font-semibold text-muted-foreground sm:grid-cols-2">
              <p className="flex items-center gap-1.5">
                <CalendarClock className="h-3.5 w-3.5 text-accent" />
                الفتح: {formatDateTime(current.start_at, current.timezone)}
              </p>
              <p className="flex items-center gap-1.5">
                <CalendarClock className="h-3.5 w-3.5 text-primary" />
                الإغلاق: {formatDateTime(current.end_at, current.timezone)}
              </p>
            </div>
            <p className="text-[11px] font-bold text-foreground">
              أقسام مكتملة: {fullDepartments} من {current.departments.length}
            </p>
          </div>
        ) : (
          <p className="mt-2 text-xs text-muted-foreground">
            مفيش تصويت منشور حاليًا. ابدأ بإنشاء تصويت جديد وحدد المواعيد والسعات.
          </p>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onCreatePoll}
            className="rounded-full bg-primary px-3 py-1.5 text-[11px] font-bold text-primary-foreground transition hover:bg-primary/90"
          >
            إنشاء تصويت جديد
          </button>
          <button
            type="button"
            onClick={onOpenPolls}
            className="rounded-full border border-border px-3 py-1.5 text-[11px] font-bold text-muted-foreground transition hover:text-primary"
          >
            إدارة التصويتات
          </button>
        </div>
      </div>

      <div className="rounded-3xl border border-border bg-card p-4 shadow-card">
        <h2 className="flex items-center gap-2 font-heading text-sm font-extrabold text-primary">
          <ListChecks className="h-4 w-4 text-accent" />
          أحدث الحجوزات
        </h2>
        {data && data.recent && data.recent.length ? (
          <ul className="mt-2 divide-y divide-border/70">
            {data.recent.map((item) => (
              <li key={item.id} className="flex items-center gap-2 py-2">
                <ParticipantAvatar
                  size="xs"
                  name={item.name}
                  gender={item.gender}
                  photoUrl={item.photo_url}
                />
                <span className="min-w-0 flex-1 truncate text-xs font-semibold text-foreground">
                  {item.name}
                </span>
                <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold text-secondary-foreground">
                  {item.department}
                </span>
                <span className="shrink-0 font-mono text-[10px] text-muted-foreground" dir="ltr">
                  {formatClock(item.reserved_at)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-muted-foreground">لسه مفيش حجوزات.</p>
        )}
      </div>

      <div className="rounded-2xl bg-secondary/70 px-3 py-2 text-[11px] font-semibold text-secondary-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Users className="h-3.5 w-3.5" />
          كل الحجوزات بتتأكد على السيرفر بوقت وترتيب دقيقين.
        </span>
      </div>
    </div>
  );
}