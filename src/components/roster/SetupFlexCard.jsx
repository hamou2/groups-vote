import React from 'react';
import { cleanFlex, coverageTotal, resolveFlexCoverage } from '@/lib/roster';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

const MODES = [
  { key: 'fixed', label: 'تغطية ثابتة' },
  { key: 'manual', label: 'أنا أختار الأيام' },
  { key: 'ai', label: 'الذكاء الاصطناعي يوزّعها' },
];

export default function SetupFlexCard({ draft, setDraft, calendar, required }) {
  const flex = cleanFlex(draft.flexibility);
  const patch = (changes) =>
    setDraft({ ...draft, flexibility: { ...flex, ...changes } });

  const toggleDay = (day) => {
    const days = flex.days.includes(day)
      ? flex.days.filter((item) => item !== day)
      : [...flex.days, day].sort((a, b) => a - b);
    patch({ days });
  };

  const preview = resolveFlexCoverage({
    settings: { ...draft, coverage: null },
    calendar,
    declared: null,
    required,
  });
  const chosen = flex.days
    .map((day) => `${day} (${coverageTotal({ [String(day)]: preview[String(day)] })})`)
    .join('، ');

  return (
    <section className="space-y-3 rounded-3xl border border-border bg-card p-4 shadow-card">
      <div className="flex items-center gap-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-[11px] font-extrabold text-primary-foreground">
          3
        </span>
        <h3 className="font-heading text-sm font-extrabold text-primary">أعداد الأشخاص في الأيام</h3>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {MODES.map((mode) => (
          <button
            key={mode.key}
            type="button"
            onClick={() => patch({ mode: mode.key })}
            className={cn(
              'rounded-full border px-3 py-1 text-[11px] font-bold transition',
              flex.mode === mode.key
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-background text-foreground'
            )}
          >
            {mode.label}
          </button>
        ))}
      </div>

      {flex.mode === 'manual' ? (
        <div className="space-y-2">
          <Label className="text-[11px]">اختار الأيام اللي عايزها مختلفة</Label>
          <div className="flex flex-wrap gap-1">
            {calendar.map((item) => (
              <button
                key={item.day}
                type="button"
                onClick={() => toggleDay(item.day)}
                className={cn(
                  'h-7 w-7 rounded-lg border text-[11px] font-bold',
                  flex.days.includes(item.day)
                    ? 'border-accent bg-accent text-accent-foreground'
                    : 'border-border bg-background text-muted-foreground'
                )}
              >
                {item.day}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Label className="text-[11px]">عدد الأشخاص في الأيام دي</Label>
            <Input
              type="number"
              min={0}
              max={60}
              value={flex.count || ''}
              onChange={(event) => patch({ count: Math.max(0, Number(event.target.value) || 0) })}
              className="w-20 text-center font-bold"
              placeholder="3"
            />
          </div>
          <p className="text-[10px] text-muted-foreground">
            {flex.days.length
              ? `الأيام المختارة: ${chosen} — باقي الأيام تتوازن تلقائيًا عشان مجموع الشفتات يفضل مظبوط.`
              : 'اختار يوم أو أكتر وحدد عدد الأشخاص فيه (أكتر أو أقل من الأيام العادية).'}
          </p>
        </div>
      ) : null}

      {flex.mode === 'ai' ? (
        <p className="rounded-xl bg-secondary px-3 py-2 text-[10px] font-bold leading-relaxed text-secondary-foreground">
          مفيش أي حدود تختارها: الذكاء الاصطناعي حر يغيّر أعداد الأشخاص في أي يوم لكل نوع على حدة — مثلًا
          3 نايت في يوم بدل 2 عادي — مع ثوابت الجدول: أقصى 3 أيام عمل في الأسبوع الواحد، وممنوع شفت صباحي
          بعد نايت — عشان يلبي أكبر قدر من الرغبات ويطلع جدول مظبوط.
        </p>
      ) : null}

      {flex.mode === 'fixed' ? (
        <p className="text-[10px] text-muted-foreground">
          كل يوم بنفس العدد الأساسي، ومفيش أيام مختلفة.
        </p>
      ) : null}
    </section>
  );
}