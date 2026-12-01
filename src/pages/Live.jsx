import React from 'react';
import { Loader2, Radio } from 'lucide-react';
import LiveWatchCard from '@/components/home/LiveWatchCard';
import UpcomingPolls from '@/components/home/UpcomingPolls';
import { Button } from '@/components/ui/button';
import usePollState from '@/hooks/usePollState';

const DAY_MS = 24 * 60 * 60 * 1000;

function hasLiveOrSoon(polls, now) {
  return (polls || []).some((poll) => {
    if (!poll.results_public || poll.can_view === false) return false;
    if (poll.status === 'active') return true;
    const start = Date.parse(poll.start_at);
    return poll.status === 'scheduled' && Number.isFinite(start) && start - now <= DAY_MS;
  });
}

function hasUpcoming(polls, now) {
  return (polls || []).some((poll) => {
    if (poll.status !== 'scheduled') return false;
    const start = Date.parse(poll.start_at);
    return Number.isFinite(start) && start > now;
  });
}

export default function Live() {
  const { state, loading, offline, refresh } = usePollState();
  const polls = (state && state.polls) || [];
  const now = Date.now();
  const hasContent = hasLiveOrSoon(polls, now) || hasUpcoming(polls, now);

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <div className="mb-5 flex items-center gap-2">
        <span className="grid h-10 w-10 place-items-center rounded-2xl bg-secondary text-primary">
          <Radio className="h-5 w-5" />
        </span>
        <div>
          <h1 className="font-heading text-lg font-extrabold text-primary">اللايف</h1>
          <p className="text-xs text-muted-foreground">
            تابع التصويت لحظة بلحظة، وشوف التصويتات القادمة.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : offline ? (
        <div className="rounded-3xl border border-border bg-card p-6 text-center shadow-card">
          <p className="text-sm font-semibold text-muted-foreground">
            تعذّر تحميل التصويتات دلوقتي.
          </p>
          <Button variant="outline" className="mt-3 rounded-full" onClick={refresh}>
            حاول تاني
          </Button>
        </div>
      ) : !hasContent ? (
        <div className="rounded-3xl border border-border bg-card p-8 text-center shadow-card">
          <p className="text-sm font-extrabold text-primary">مفيش تصويت لايف أو قادم حاليًا.</p>
          <p className="mt-1.5 text-xs text-muted-foreground">
            أول ما يتحدد تصويت جديد هيظهر هنا.
          </p>
        </div>
      ) : (
        <div className="-mx-4">
          <LiveWatchCard polls={polls} />
          <UpcomingPolls polls={polls} />
        </div>
      )}
    </div>
  );
}