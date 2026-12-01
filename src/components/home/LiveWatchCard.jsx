import React from 'react';
import { Link } from 'react-router-dom';
import { Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Countdown from '@/components/Countdown';
import { monthYearLabel } from '@/lib/format';
import { cn } from '@/lib/utils';

const DAY_MS = 24 * 60 * 60 * 1000;

// Shown while a poll is running, and up to a day before it starts, so anyone can
// follow the reservations live without taking part in the vote. A public poll is
// watched by every group; a private one only by its own group.
export default function LiveWatchCard({ polls }) {
  const now = Date.now();
  const list = (polls || []).filter((p) => p.results_public && p.can_view !== false);
  const live = list.find((p) => p.status === 'active');
  const soon = list
    .filter((p) => {
      const start = Date.parse(p.start_at);
      return p.status === 'scheduled' && Number.isFinite(start) && start - now <= DAY_MS;
    })
    .sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at))[0];

  const poll = live || soon;
  if (!poll) return null;

  const isLive = poll.status === 'active';
  const capacity = Number(poll.total_capacity) || 0;
  const reserved = Number(poll.total_reserved) || 0;
  const remaining = Math.max(0, capacity - reserved);

  return (
    <section className="mx-auto max-w-5xl px-4 pb-8">
      <div className="rounded-3xl border border-accent/40 bg-card p-5 shadow-soft">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-extrabold',
              isLive ? 'bg-destructive/10 text-destructive' : 'bg-warning/15 text-warning'
            )}
          >
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                isLive ? 'animate-soft-pulse bg-destructive' : 'bg-warning'
              )}
            />
            {isLive ? 'live الآن' : 'قرب يبدأ'}
          </span>
          {poll.group ? (
            <span className="rounded-full bg-primary px-2.5 py-1 text-[10px] font-extrabold text-primary-foreground">
              جروب {poll.group}
            </span>
          ) : null}
          <h2 className="font-heading text-sm font-extrabold text-primary">
            شاهد تصويت «{poll.title}» لحظة بلحظة
          </h2>
        </div>

        <p className="mt-1.5 text-[11px] font-semibold text-muted-foreground">
          {monthYearLabel(poll.month, poll.year)} · {reserved} حجز من {capacity} مقعد · فاضل{' '}
          {remaining}
        </p>

        {isLive ? (
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            بتتفرج على الحجز لحظة بلحظة من غير ما تشارك أو تحجز.
          </p>
        ) : (
          <div className="mt-3">
            <Countdown targetIso={poll.start_at} label="بيبدأ بعد" />
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              أول ما يبدأ، هتقدر تتفرج على التصويت لايف من غير ما تشارك.
            </p>
          </div>
        )}

        <Button asChild variant={isLive ? 'default' : 'outline'} className="mt-4 rounded-full">
          <Link to={`/results/${poll.id}`}>
            <Eye className="me-1.5 h-4 w-4" />
            {isLive ? 'شاهد التصويت لايف' : 'شوف التصويت'}
          </Link>
        </Button>
      </div>
    </section>
  );
}