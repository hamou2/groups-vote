import React from 'react';
import ParticipantRow from '@/components/vote/ParticipantRow';
import { formatDateTime, monthYearLabel } from '@/lib/format';
import { statusLabel } from '@/lib/pollStatus';

export default function PollResults({ poll }) {
  if (!poll) return null;

  return (
    <div>
      <div className="rounded-3xl border border-border bg-card p-5 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-heading text-xl font-extrabold text-primary">{poll.title}</h1>
          <span className="rounded-full bg-secondary px-3 py-1 text-[11px] font-bold text-secondary-foreground">
            {statusLabel(poll.status)}
          </span>
        </div>
        <p className="mt-1 text-xs font-semibold text-muted-foreground">
          {monthYearLabel(poll.month, poll.year)} · {poll.total_reserved} حجز من{' '}
          {poll.total_capacity}
        </p>
        <p className="mt-2 text-[11px] text-muted-foreground">
          من {formatDateTime(poll.start_at, poll.timezone)} إلى{' '}
          {formatDateTime(poll.end_at, poll.timezone)}
        </p>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {poll.departments.map((department) => (
          <div
            key={department.id}
            className="rounded-3xl border border-border bg-card p-4 shadow-card"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading text-sm font-extrabold text-primary">
                {department.icon ? <span className="me-1">{department.icon}</span> : null}
                {department.name}
              </h2>
              <span className="text-[11px] font-bold text-accent">
                {department.reserved_count} / {department.capacity}
              </span>
            </div>
            <ul className="mt-2 space-y-0.5">
              {department.reservations.length ? (
                department.reservations.map((reservation) => (
                  <ParticipantRow
                    key={reservation.id}
                    reservation={reservation}
                    timezone={poll.timezone}
                  />
                ))
              ) : (
                <li className="rounded-xl bg-muted/60 px-3 py-2 text-center text-[11px] text-muted-foreground">
                  مفيش حجوزات في القسم ده.
                </li>
              )}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}