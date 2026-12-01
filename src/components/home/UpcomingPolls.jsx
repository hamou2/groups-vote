import React from 'react';
import { CalendarDays } from 'lucide-react';
import { formatDate } from '@/lib/format';

// Every poll that has not started yet: only the group and the day.
export default function UpcomingPolls({ polls }) {
  const now = Date.now();
  const upcoming = (polls || [])
    .filter((poll) => {
      if (poll.status !== 'scheduled') return false;
      const start = Date.parse(poll.start_at);
      return Number.isFinite(start) && start > now;
    })
    .sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at));

  if (!upcoming.length) return null;

  return (
    <section className="mx-auto max-w-5xl px-4 pb-8">
      <div className="rounded-3xl border border-border bg-card p-5 shadow-card">
        <h2 className="font-heading text-sm font-extrabold text-primary">التصويتات القادمة</h2>
        <ul className="mt-3 space-y-2">
          {upcoming.map((poll) => (
            <li
              key={poll.id}
              className="flex items-center justify-between gap-3 rounded-2xl bg-secondary/60 px-3 py-2"
            >
              <span className="rounded-full bg-primary px-2.5 py-1 text-[11px] font-extrabold text-primary-foreground">
                {poll.group || '—'}
              </span>
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                <CalendarDays className="h-3.5 w-3.5" />
                {formatDate(poll.start_at, poll.timezone)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}