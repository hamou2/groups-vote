import React from 'react';
import { CalendarClock } from 'lucide-react';
import { formatDateTime, monthYearLabel } from '@/lib/format';
import { statusLabel } from '@/lib/pollStatus';

export default function PollPreview({ poll }) {
  const departments = poll.departments || [];
  const totalCapacity = departments.reduce(
    (sum, department) => sum + (Number(department.capacity) || 0),
    0
  );

  return (
    <div className="rounded-3xl border border-dashed border-accent/50 bg-background p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="rounded-full bg-accent/15 px-2.5 py-1 text-[10px] font-bold text-accent">
          معاينة قبل النشر
        </span>
        <span className="text-[10px] font-bold text-muted-foreground">
          {statusLabel(poll.status || 'draft')}
        </span>
      </div>

      <h3 className="font-heading text-lg font-extrabold text-primary">
        {poll.title || 'بدون عنوان'}
      </h3>
      <p className="mt-1 text-[11px] font-semibold text-muted-foreground">
        {monthYearLabel(poll.month, poll.year)} · {poll.timezone || 'Africa/Cairo'}
      </p>

      <div className="mt-2 grid gap-1.5 rounded-2xl bg-secondary/70 p-2.5 text-[11px] font-semibold text-secondary-foreground sm:grid-cols-2">
        <p className="flex items-center gap-1.5">
          <CalendarClock className="h-3.5 w-3.5 text-accent" />
          {poll.start_at ? formatDateTime(poll.start_at, poll.timezone) : 'الفتح غير محدد'}
        </p>
        <p className="flex items-center gap-1.5">
          <CalendarClock className="h-3.5 w-3.5 text-primary" />
          {poll.end_at ? formatDateTime(poll.end_at, poll.timezone) : 'الإغلاق غير محدد'}
        </p>
      </div>

      {poll.instructions ? (
        <p className="mt-2 rounded-xl bg-primary/5 px-3 py-2 text-[11px] leading-relaxed text-primary">
          {poll.instructions}
        </p>
      ) : null}

      <p className="mt-3 text-[11px] font-bold text-muted-foreground">
        الأقسام ({departments.length}) · إجمالي المقاعد {totalCapacity}
      </p>
      <ul className="mt-1.5 space-y-1">
        {departments.map((department, index) => (
          <li
            key={department.id || `preview-${index}`}
            className="flex items-center justify-between rounded-xl border border-border bg-card px-2.5 py-1.5 text-[11px]"
          >
            <span className="truncate font-bold text-foreground">
              {department.icon ? <span className="me-1">{department.icon}</span> : null}
              {department.name || `قسم ${index + 1}`}
            </span>
            <span className="shrink-0 font-bold text-accent">
              سعة {Number(department.capacity) || 0}
            </span>
          </li>
        ))}
      </ul>

      <p className="mt-2 text-[10px] text-muted-foreground">
        النتائج {poll.results_public ? 'معروضة للزوار بعد الإغلاق' : 'غير معلنة'} ·{' '}
        {poll.capacities_visible ? 'السعات ظاهرة قبل البدء' : 'السعات مخفية قبل البدء'}
      </p>
    </div>
  );
}