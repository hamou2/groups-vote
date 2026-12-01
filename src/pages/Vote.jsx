import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarX2, Loader2, Vote as VoteIcon } from 'lucide-react';
import DepartmentsPreview from '@/components/vote/DepartmentsPreview';
import ParticipantRegistration from '@/components/vote/ParticipantRegistration';
import VotingPanel from '@/components/vote/VotingPanel';
import { Button } from '@/components/ui/button';
import { departmentsForDisplay } from '@/lib/departmentOrder';
import usePollState from '@/hooks/usePollState';
import { useParticipant } from '@/lib/participantStore';

export default function Vote() {
  const { state, loading, offline, refresh } = usePollState();
  const { participant, loading: participantLoading } = useParticipant();
  const [readyToVote, setReadyToVote] = useState(false);
  const initialised = useRef(false);

  useEffect(() => {
    if (!initialised.current && !participantLoading) {
      initialised.current = true;
      setReadyToVote(Boolean(participant));
    }
  }, [participant, participantLoading]);

  const poll = state && state.current;

  return (
    <div className="min-h-[60vh] bg-background">
      {participantLoading || (loading && !state) ? (
        <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-20 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin" />
          <p className="text-xs font-semibold">بنحمّل بيانات التصويت…</p>
        </div>
      ) : !poll ? (
        <div className="mx-auto max-w-xl px-4 py-6">
          <div className="rounded-3xl border border-border bg-card p-5 text-center shadow-soft">
            <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-secondary text-primary">
              <CalendarX2 className="h-7 w-7" />
            </div>
            <h1 className="font-heading text-xl font-extrabold text-primary">
              مفيش تصويت متاح حاليًا
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {participant
                ? 'تابع الموقع، وهتلاقي هنا أي تصويت جديد أول ما يتم تحديد موعده.'
                : 'بس تقدر تسجل بياناتك من دلوقتي، وهتتحفظ لكل التصويتات الجاية من غير ما تدخلها تاني.'}
            </p>
            {participant ? (
              <Button asChild variant="outline" className="mt-4 rounded-full">
                <Link to="/">الرجوع للرئيسية</Link>
              </Button>
            ) : null}
          </div>

          {!participant ? (
            <div className="mt-3">
              <ParticipantRegistration />
            </div>
          ) : null}
        </div>
      ) : !participant || !readyToVote ? (
        <div>
          <div className="mx-auto max-w-xl px-4 py-6">
            <div className="mb-3 flex items-center gap-2 rounded-2xl bg-primary/5 px-3 py-2 text-xs font-bold text-primary">
              <VoteIcon className="h-4 w-4" />
              {poll.title}
            </div>
            <ParticipantRegistration
              onComplete={() => setReadyToVote(true)}
              completeLabel="دخول التصويت"
            />
          </div>
          {poll.status === 'scheduled' ? (
            <div className="mx-auto max-w-5xl px-4 pb-8">
              <DepartmentsPreview
                departments={departmentsForDisplay(poll.departments, poll)}
                capacitiesVisible={poll.capacities_visible}
              />
            </div>
          ) : null}
        </div>
      ) : (
        <VotingPanel
          poll={poll}
          serverTime={state.server_time}
          participant={participant}
          onRefresh={refresh}
          offline={offline}
        />
      )}
    </div>
  );
}