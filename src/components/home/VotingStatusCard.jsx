import React from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarClock,
  CalendarX2,
  CheckCircle2,
  Clock3,
  DoorOpen,
  Radio,
  Users,
} from 'lucide-react';
import Countdown from '@/components/Countdown';
import DepartmentAvailability from '@/components/home/DepartmentAvailability';
import { Button } from '@/components/ui/button';
import { formatDateTime, monthYearLabel } from '@/lib/format';

function Shell({ children }) {
  return <div className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-7">{children}</div>;
}

function StatusPill({ tone = 'muted', children }) {
  const tones = {
    scheduled: 'bg-warning/15 text-warning',
    active: 'bg-success/15 text-success',
    done: 'bg-primary/10 text-primary',
    muted: 'bg-muted text-muted-foreground',
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${tones[tone] || tones.muted}`}
    >
      {children}
    </span>
  );
}

function PollTimes({ poll }) {
  return (
    <div className="grid gap-2 rounded-2xl bg-secondary/70 p-3 text-xs sm:grid-cols-2">
      <p className="flex items-center gap-2 text-secondary-foreground">
        <CalendarClock className="h-4 w-4 text-accent" />
        <span>
          <span className="font-bold">الفتح: </span>
          {formatDateTime(poll.start_at, poll.timezone)}
        </span>
      </p>
      <p className="flex items-center gap-2 text-secondary-foreground">
        <Clock3 className="h-4 w-4 text-primary" />
        <span>
          <span className="font-bold">الإغلاق: </span>
          {formatDateTime(poll.end_at, poll.timezone)}
        </span>
      </p>
    </div>
  );
}

export default function VotingStatusCard({ state, loading, offline, onRefresh }) {
  if (loading && !state) {
    return (
      <Shell>
        <div className="space-y-3">
          <div className="h-4 w-28 animate-pulse rounded-full bg-muted" />
          <div className="h-7 w-2/3 animate-pulse rounded-full bg-muted" />
          <div className="h-16 w-full animate-pulse rounded-2xl bg-muted" />
          <div className="h-10 w-40 animate-pulse rounded-full bg-muted" />
        </div>
      </Shell>
    );
  }

  const poll = state && state.current;
  const offsetMs = state && state.server_time ? Date.parse(state.server_time) - Date.now() : 0;

  if (!poll) {
    return (
      <Shell>
        <div className="text-center">
          <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-secondary text-primary">
            <CalendarX2 className="h-8 w-8" />
          </div>
          <h2 className="font-heading text-xl font-extrabold text-primary">
            مفيش تصويت متاح حاليًا
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            تابع الموقع، وهتلاقي هنا أي تصويت جديد أول ما يتم تحديد موعده.
          </p>
        </div>
      </Shell>
    );
  }

  const status = poll.status;

  if (status === 'scheduled') {
    return (
      <Shell>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <StatusPill tone="scheduled">
              <CalendarClock className="h-3.5 w-3.5" /> التصويت لم يبدأ بعد.
            </StatusPill>
            <span className="text-xs font-semibold text-muted-foreground">
              {monthYearLabel(poll.month, poll.year)}
            </span>
          </div>
          <div>
            <h2 className="font-heading text-xl font-extrabold text-primary sm:text-2xl">
              {poll.title}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              سجّل بياناتك من الآن، والحجز يفتح في الموعد المحدد.
            </p>
          </div>
          <PollTimes poll={poll} />
          <Countdown
            targetIso={poll.start_at}
            offsetMs={offsetMs}
            onDone={onRefresh}
            label="متبقي على بداية التصويت"
          />
          <Button asChild className="rounded-full">
            <Link to="/vote">
              <DoorOpen className="me-1.5 h-4 w-4" />
              عرض تفاصيل التصويت
            </Link>
          </Button>
        </div>
      </Shell>
    );
  }

  if (status === 'active') {
    return (
      <Shell>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <StatusPill tone="active">
              <span className="h-2 w-2 animate-soft-pulse rounded-full bg-success" />
              التصويت مفتوح الآن
            </StatusPill>
            <span className="text-xs font-semibold text-muted-foreground">
              {monthYearLabel(poll.month, poll.year)}
            </span>
          </div>
          <div>
            <h2 className="font-heading text-xl font-extrabold text-primary sm:text-2xl">
              {poll.title}
            </h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-accent" />
                {poll.remaining} مقعد متبقي من {poll.total_capacity}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Radio className="h-3.5 w-3.5 text-accent" />
                تحديث لحظي
              </span>
            </p>
          </div>
          <PollTimes poll={poll} />
          <Countdown
            targetIso={poll.end_at}
            offsetMs={offsetMs}
            onDone={onRefresh}
            label="متبقي على إغلاق التصويت"
          />
          {poll.capacities_visible ? (
            <DepartmentAvailability departments={poll.departments} compact />
          ) : null}
          <Button asChild size="lg" className="w-full rounded-full sm:w-auto">
            <Link to="/vote">
              <DoorOpen className="me-1.5 h-4 w-4" />
              دخول التصويت
            </Link>
          </Button>
        </div>
      </Shell>
    );
  }

  if (status === 'completed') {
    return (
      <Shell>
        <div className="space-y-3">
          <StatusPill tone="done">
            <CheckCircle2 className="h-3.5 w-3.5" /> تم الانتهاء من التصويت
          </StatusPill>
          <h2 className="font-heading text-xl font-extrabold text-primary sm:text-2xl">
            {poll.title}
          </h2>
          <p className="text-sm font-semibold text-foreground">
            تم الانتهاء من التصويت — جميع الأقسام اكتملت.
          </p>
          <PollTimes poll={poll} />
          {poll.results_public ? (
            <Button asChild variant="outline" className="rounded-full">
              <Link to={`/results/${poll.id}`}>عرض النتائج</Link>
            </Button>
          ) : null}
        </div>
      </Shell>
    );
  }

  const manualClose = Boolean(poll.closed_at);
  return (
    <Shell>
      <div className="space-y-3">
        <StatusPill tone="muted">
          <Clock3 className="h-3.5 w-3.5" />
          {manualClose ? 'التصويت مغلق حاليًا.' : 'انتهى وقت التصويت.'}
        </StatusPill>
        <h2 className="font-heading text-xl font-extrabold text-primary sm:text-2xl">
          {poll.title}
        </h2>
        <p className="text-sm text-muted-foreground">
          {monthYearLabel(poll.month, poll.year)} — الحجز متوقف، وتقدر تشوف النتائج لو متاحة.
        </p>
        <PollTimes poll={poll} />
        {poll.results_public ? (
          <Button asChild variant="outline" className="rounded-full">
            <Link to={`/results/${poll.id}`}>عرض النتائج</Link>
          </Button>
        ) : null}
      </div>
    </Shell>
  );
}