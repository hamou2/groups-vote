import React from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck2, ShieldCheck, Sparkles, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import HeroEmblem from '@/components/home/HeroEmblem';
import HomeVoting from '@/components/home/HomeVoting';
import PollResults from '@/components/results/PollResults';
import ParticipantAvatar from '@/components/ParticipantAvatar';
import usePollState from '@/hooks/usePollState';
import { useParticipant } from '@/lib/participantStore';

const STEPS = [
  {
    icon: UserRound,
    title: 'سجّل بياناتك مرة واحدة',
    text: 'اسمك ومجموعتك ونوعك وصورتك (اختياري) بتتحفظ، ومش هتحتاج تدخلها تاني في أي تصويت جديد.',
  },
  {
    icon: CalendarCheck2,
    title: 'احجز قسمك في الموعد',
    text: 'الحجز بيفتح في الوقت المحدد وبيقفل أوتوماتيك. الأسبقية للي يحجز الأول.',
  },
  {
    icon: ShieldCheck,
    title: 'نتائج مضمونة',
    text: 'كل حجز بيتأكد على السيرفر بوقت وترتيب دقيقين، والسعة مش بتزيد أبدًا.',
  },
];

export default function Home() {
  const { state, loading, offline, refresh } = usePollState();
  const { participant, loading: participantLoading } = useParticipant();
  const poll = state && state.current;
  const latest = state && state.latest ? state.latest : null;
  const showLatestResults = !poll && Boolean(latest && latest.results_public);

  return (
    <div>
      <section className="relative overflow-hidden bg-primary text-primary-foreground">
        <div className="pointer-events-none absolute -top-24 -start-16 h-64 w-64 rounded-full bg-accent/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 end-0 h-72 w-72 rounded-full bg-accent/20 blur-3xl" />

        <HeroEmblem />

        <div className="relative mx-auto max-w-6xl px-4 pb-16 pt-12 sm:pb-20 sm:pt-16">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-foreground/10 px-3 py-1 text-[11px] font-bold text-primary-foreground/90">
            <Sparkles className="h-3.5 w-3.5" />
            تصويت أقسام الامتياز
          </span>

          <h1 className="mt-4 font-display text-4xl font-extrabold tracking-tight sm:text-6xl">
            Groups vote
          </h1>
          <p className="mt-2 text-sm font-semibold text-primary-foreground/70">
            تصويتات أقسام الامتياز
          </p>

          <p className="mt-6 max-w-lg text-xl font-extrabold sm:text-2xl">
            أهلاً بيكم في Groups vote
          </p>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-primary-foreground/75">
            تابع تصويت الأقسام واختار قسمك في الوقت المحدد.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            {!poll ? (
              <Button
                asChild
                size="lg"
                variant="outline"
                className="rounded-full border-primary-foreground/30 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"
              >
                <Link to="/results">عرض النتائج</Link>
              </Button>
            ) : null}
            {!participant ? (
              <Button
                asChild
                size="lg"
                variant="outline"
                className="rounded-full border-primary-foreground/30 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"
              >
                <Link to="/profile">
                  <UserRound className="ms-1.5 h-4 w-4" />
                  سجّل بياناتك
                </Link>
              </Button>
            ) : null}
          </div>

          {participant ? (
            <Link
              to="/profile"
              className="mt-6 inline-flex items-center gap-2.5 rounded-full bg-primary-foreground/10 px-2 py-1.5 pe-4 text-xs font-bold text-primary-foreground transition hover:bg-primary-foreground/15"
            >
              <ParticipantAvatar
                size="xs"
                name={participant.full_name}
                gender={participant.gender}
                photoUrl={participant.photo_url}
              />
              أهلاً بيك، {participant.full_name}
            </Link>
          ) : null}
        </div>
      </section>

      <section id="voting" className="-mt-8 pb-10">
        <HomeVoting
          state={state}
          loading={loading}
          offline={offline}
          refresh={refresh}
          participant={participant}
          participantLoading={participantLoading}
        />
      </section>

      {showLatestResults ? (
        <section className="mx-auto max-w-5xl px-4 pb-10">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-heading text-lg font-extrabold text-primary">
              نتائج آخر تصويت
            </h2>
            <Button asChild variant="outline" size="sm" className="rounded-full">
              <Link to="/results">كل النتائج</Link>
            </Button>
          </div>
          <PollResults poll={latest} />
        </section>
      ) : null}

      <section className="mx-auto max-w-6xl px-4 pb-14">
        <div className="grid gap-3 sm:grid-cols-3">
          {STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.title}
                className="rounded-3xl border border-border bg-card p-5 shadow-card"
              >
                <div className="mb-3 grid h-10 w-10 place-items-center rounded-2xl bg-secondary text-primary">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="font-heading text-sm font-extrabold text-primary">{step.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{step.text}</p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}