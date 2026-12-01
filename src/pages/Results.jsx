import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { BarChart3, ChevronLeft, Loader2 } from 'lucide-react';
import PollResults from '@/components/results/PollResults';
import { Button } from '@/components/ui/button';
import usePollState from '@/hooks/usePollState';
import { monthYearLabel } from '@/lib/format';
import { statusLabel } from '@/lib/pollStatus';

export default function Results() {
  const { pollId } = useParams();
  const { state, loading } = usePollState(pollId);

  if (loading && !state) {
    return (
      <div className="mx-auto flex max-w-md items-center justify-center gap-2 px-4 py-20 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
        <span className="text-xs font-semibold">بنحمّل النتائج…</span>
      </div>
    );
  }

  if (pollId) {
    const poll = state && state.selected;
    if (!poll) {
      return (
        <div className="mx-auto max-w-md px-4 py-14 text-center">
          <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-secondary text-primary">
            <BarChart3 className="h-8 w-8" />
          </div>
          <h1 className="font-heading text-lg font-extrabold text-primary">
            النتائج غير متاحة للعرض العام
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            المسؤول لسه مفتحش نتائج التصويت ده للزوار.
          </p>
          <Button asChild variant="outline" className="mt-4 rounded-full">
            <Link to="/results">كل النتائج</Link>
          </Button>
        </div>
      );
    }

    return (
      <div className="mx-auto max-w-5xl px-4 py-6">
        <Link
          to="/results"
          className="inline-flex items-center gap-1 text-xs font-bold text-muted-foreground transition hover:text-primary"
        >
          <ChevronLeft className="h-4 w-4" />
          كل التصويتات
        </Link>

        <div className="mt-3">
          <PollResults poll={poll} />
        </div>
      </div>
    );
  }

  const polls = ((state && state.polls) || []).filter((poll) => poll.can_view !== false);

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <h1 className="font-heading text-xl font-extrabold text-primary">نتائج التصويتات</h1>
      <p className="mt-1 text-xs text-muted-foreground">
        كل تصويت محفوظ بتاريخه وأقسامه وترتيب الحاجزين.
      </p>

      {!polls.length ? (
        <div className="mt-4 rounded-3xl border border-dashed border-border bg-card p-8 text-center">
          <p className="font-heading text-sm font-extrabold text-primary">
            مفيش تصويتات منشورة لسه
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            أول ما يتم نشر تصويت، هتلاقي نتايجه هنا.
          </p>
        </div>
      ) : (
        <ul className="mt-4 space-y-2">
          {polls.map((poll) => (
            <li key={poll.id}>
              <Link
                to={`/results/${poll.id}`}
                className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-card transition hover:border-accent/50"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-extrabold text-primary">{poll.title}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {monthYearLabel(poll.month, poll.year)} · {poll.total_reserved} /{' '}
                    {poll.total_capacity} مقعد · {statusLabel(poll.status)}
                  </p>
                </div>
                {poll.results_public ? (
                  <span className="shrink-0 rounded-full bg-accent/15 px-2.5 py-1 text-[10px] font-bold text-accent">
                    معروض
                  </span>
                ) : (
                  <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-[10px] font-bold text-muted-foreground">
                    غير معلن
                  </span>
                )}
                <ChevronLeft className="h-4 w-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}