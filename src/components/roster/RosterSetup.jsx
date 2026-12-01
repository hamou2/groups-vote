import React, { useEffect, useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import SetupMonthCard from '@/components/roster/SetupMonthCard';
import SetupPeopleCard from '@/components/roster/SetupPeopleCard';
import SetupFlexCard from '@/components/roster/SetupFlexCard';
import { Button } from '@/components/ui/button';
import { buildCalendar, codesOf, coverageTotal, maxPerCodeOf, resolveFlexCoverage } from '@/lib/roster';
import { cn } from '@/lib/utils';

export default function RosterSetup({ schedule, settings, people, busy, onSubmit }) {
  const [draft, setDraft] = useState(settings);
  const [draftPeople, setDraftPeople] = useState(people);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  useEffect(() => {
    setDraftPeople(people);
  }, [people]);

  const codes = codesOf(draft);
  const calendar = buildCalendar(schedule.year, schedule.month, draft.days_count);
  const validPeople = draftPeople.filter((person) => String(person.name || '').trim());
  const required = validPeople.length * Number(draft.shifts_per_person || 0);
  const preview = resolveFlexCoverage({
    settings: { ...draft, coverage: null },
    calendar,
    declared: null,
    required,
  });
  const available = coverageTotal(preview);
  const ok = required > 0 && available === required;

  return (
    <div className="space-y-3">
      <p className="rounded-2xl bg-secondary px-3 py-2 text-[11px] font-bold text-secondary-foreground">
        كل حاجة بتحطها هنا بنفسك: أيام الشهر، العطلة الأسبوعية، الإجازات الرسمية، عدد الأشخاص، رغبات كل شخص
        مكتوبة بكلامك، وأعداد الأشخاص في الأيام لو عايز أيام مختلفة. والذكاء الاصطناعي يظبط الجدول على الأساس ده.
      </p>

      <SetupMonthCard
        schedule={schedule}
        draft={draft}
        setDraft={setDraft}
        calendar={calendar}
        codes={codes}
      />

      <SetupPeopleCard
        people={draftPeople}
        setPeople={setDraftPeople}
        maxPerCode={maxPerCodeOf(draft)}
        codes={codes.map((code) => code.key)}
      />

      <SetupFlexCard draft={draft} setDraft={setDraft} calendar={calendar} required={required} />

      <div
        className={cn(
          'rounded-2xl px-3 py-2 text-[11px] font-bold',
          ok ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'
        )}
      >
        المطلوب: {required} شفت ({validPeople.length} شخص × {draft.shifts_per_person}) — التغطية الحالية:{' '}
        {available} شفت.
        {ok ? ' الأرقام مظبوطة.' : ' الفرق هيتظبط تلقائيًا على الأيام قبل التوليد.'}
      </div>

      <Button
        type="button"
        className="w-full rounded-full"
        disabled={busy || validPeople.length === 0}
        onClick={() => onSubmit({ settings: { ...draft, coverage: null }, people: draftPeople })}
      >
        {busy ? (
          <Loader2 className="me-1.5 h-4 w-4 animate-spin" />
        ) : (
          <Sparkles className="me-1.5 h-4 w-4" />
        )}
        احفظ وولّد الجدول بالذكاء الاصطناعي
      </Button>
    </div>
  );
}