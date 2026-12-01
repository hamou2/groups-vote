import React, { useEffect, useRef, useState } from 'react';
import { CalendarX2, Lock } from 'lucide-react';
import Countdown from '@/components/Countdown';
import DepartmentsPreview from '@/components/vote/DepartmentsPreview';
import ParticipantRegistration from '@/components/vote/ParticipantRegistration';
import VotingPanel from '@/components/vote/VotingPanel';
import { departmentsForDisplay } from '@/lib/departmentOrder';
import { monthYearLabel } from '@/lib/format';
import { statusLabel } from '@/lib/pollStatus';

export default function HomeVoting({
  state,
  loading,
  offline,
  refresh,
  participant,
  participantLoading,
}) {
  const [readyToVote, setReadyToVote] = useState(false);
  const initialised = useRef(false);

  useEffect(() => {
    if (!initialised.current && !participantLoading) {
      initialised.current = true;
      setReadyToVote(Boolean(participant));
    }
  }, [participant, participantLoading]);

  const poll = state ? state.current : null;
  const offsetMs = state && state.server_time ? Date.parse(state.server_time) - Date.now() : 0;

  if (participantLoading || (loading && !state)) {
    return (
      <div className="mx-auto max-w-xl px-4">
        <div className="h-32 animate-pulse rounded-3xl bg-muted" />
      </div>
    );
  }

  if (!poll) {
    return (
      <div className="mx-auto max-w-xl px-4">
        <div className="rounded-3xl border border-border bg-card p-5 text-center shadow-soft sm:p-7">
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
      </div>
    );
  }

  if (!participant || !readyToVote) {
    const locked = poll.status === 'scheduled';
    return (
      <>
      <div className="mx-auto max-w-xl space-y-3 px-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-3xl border border-border bg-card px-4 py-3 shadow-card">
          <div className="min-w-0">
            <p className="truncate font-heading text-sm font-extrabold text-primary">{poll.title}</p>
            <p className="text-[11px] font-semibold text-muted-foreground">
              {monthYearLabel(poll.month, poll.year)} · {statusLabel(poll.status)}
            </p>
          </div>
          {locked ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-warning/15 px-3 py-1 text-[11px] font-bold text-warning">
              <Lock className="h-3.5 w-3.5" />
              التصويت مقفول
            </span>
          ) : null}
        </div>

        {locked ? (
          <div className="rounded-3xl border border-border bg-card px-4 py-3 shadow-card">
            <Countdown
              targetIso={poll.start_at}
              offsetMs={offsetMs}
              onDone={refresh}
              label="متبقي على بداية التصويت"
            />
            <p className="mt-2 text-[11px] font-semibold text-muted-foreground">
              التصويت هيفتح أوتوماتيك في الموعد من غير ما تعمل تحديث للصفحة.
            </p>
          </div>
        ) : null}

        <ParticipantRegistration
          onComplete={() => setReadyToVote(true)}
          completeLabel="دخول التصويت"
        />
      </div>

      {locked ? (
        <div className="mx-auto mt-3 max-w-5xl px-4">
          <DepartmentsPreview
            departments={departmentsForDisplay(poll.departments, poll)}
            capacitiesVisible={poll.capacities_visible}
          />
        </div>
      ) : null}
      </>
    );
  }

  return (
    <VotingPanel
      poll={poll}
      serverTime={state.server_time}
      participant={participant}
      onRefresh={refresh}
      offline={offline}
    />
  );
}