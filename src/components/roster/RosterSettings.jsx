import React, { useEffect, useState } from 'react';
import { Loader2, Plus, Save, Trash2 } from 'lucide-react';
import RosterCoverage from '@/components/roster/RosterCoverage';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { WEEKDAY_NAMES, buildCalendar, codesOf, daysInMonth } from '@/lib/roster';
import { cn } from '@/lib/utils';

const EFFECTS = [
  { value: 'none', label: 'بدون تغطية (صفر شفتات)' },
  { value: 'reduced', label: 'تغطية مخفّضة بأرقام أحددها' },
  { value: 'normal', label: 'تغطية عادية وبس معلّمة' },
];

function CountsRow({ value, onChange, codes, compact }) {
  return (
    <div className={cn('flex flex-wrap gap-1.5', compact ? 'mt-1' : 'mt-1.5')}>
      {codes.map((code) => (
        <label key={code.key} className="flex items-center gap-1 text-[10px] font-bold">
          <span className="font-mono text-primary">{code.key}</span>
          <input
            type="number"
            min={0}
            max={60}
            value={(value || {})[code.key] || 0}
            onChange={(event) => onChange(code.key, event.target.value)}
            className="w-11 rounded-md border border-input bg-background px-1 py-0.5 text-center"
          />
        </label>
      ))}
    </div>
  );
}

export default function RosterSettings({ schedule, settings, peopleCount, busy, onSave }) {
  const [draft, setDraft] = useState(settings);
  const calendar = buildCalendar(schedule.year, schedule.month, draft.days_count);
  const codes = codesOf(draft);
  const aiMode = Boolean(draft.flexibility && draft.flexibility.mode === 'ai');

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const patch = (changes) => setDraft({ ...draft, ...changes });

  const setCounts = (field, key, value) => {
    patch({ [field]: { ...(draft[field] || {}), [key]: Math.max(0, Math.min(60, Number(value) || 0)) } });
  };

  const setCode = (index, key, value) => {
    const next = codes.map((code, position) => (position === index ? { ...code, [key]: value } : code));
    patch({ codes: next });
  };

  const toggleWeekend = (weekday) => {
    const days = Array.isArray(draft.weekend_days) ? draft.weekend_days.map(Number) : [];
    patch({
      weekend_days: days.includes(weekday) ? days.filter((day) => day !== weekday) : [...days, weekday],
    });
  };

  const setHoliday = (index, changes) => {
    const holidays = (draft.holidays || []).map((item, position) =>
      position === index ? { ...item, ...changes } : item
    );
    patch({ holidays });
  };

  return (
    <div className="space-y-3">
      <div className="space-y-3 rounded-3xl border border-border bg-card p-4 shadow-card">
        <h3 className="font-heading text-sm font-extrabold text-primary">
          {schedule.month}/{schedule.year} — {calendar.length} يوم
        </h3>

        <div className="space-y-1.5">
          <Label>الرموز المفعّلة</Label>
          <div className="space-y-1.5">
            {codes.map((code, index) => (
              <div key={`code-${index}`} className="flex flex-wrap items-center gap-1.5">
                <Input
                  value={code.key}
                  onChange={(event) => setCode(index, 'key', event.target.value.slice(0, 4))}
                  className="w-14 text-center font-mono"
                  aria-label="رمز الشفت"
                />
                <Input
                  value={code.name}
                  onChange={(event) => setCode(index, 'name', event.target.value)}
                  className="min-w-[7rem] flex-1"
                  placeholder="اسم الشفت"
                />
                <input
                  type="color"
                  value={code.color}
                  onChange={(event) => setCode(index, 'color', event.target.value)}
                  className="h-9 w-10 rounded-md border border-input bg-background"
                  aria-label="لون الشفت"
                />
                <select
                  value={code.shift_type}
                  onChange={(event) => setCode(index, 'shift_type', event.target.value)}
                  className="rounded-md border border-input bg-background px-2 py-2 text-xs"
                >
                  <option value="day">نهار</option>
                  <option value="night">ليل</option>
                </select>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="text-destructive"
                  aria-label="حذف الرمز"
                  onClick={() => patch({ codes: codes.filter((_, position) => position !== index) })}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-full text-[11px]"
            onClick={() =>
              patch({
                codes: [...codes, { key: '', name: '', color: '#0f766e', shift_type: 'day' }],
              })
            }
          >
            <Plus className="me-1 h-3 w-3" />
            إضافة رمز
          </Button>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="roster-days">عدد أيام الشهر</Label>
            <Input
              id="roster-days"
              type="number"
              min={1}
              max={daysInMonth(schedule.year, schedule.month)}
              value={draft.days_count || calendar.length}
              onChange={(event) =>
                patch({
                  days_count: Math.max(
                    1,
                    Math.min(
                      daysInMonth(schedule.year, schedule.month),
                      Number(event.target.value) || calendar.length
                    )
                  ),
                })
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="roster-shifts">عدد الشفتات لكل شخص في الشهر</Label>
            <Input
              id="roster-shifts"
              type="number"
              min={1}
              max={31}
              value={draft.shifts_per_person}
              onChange={(event) => patch({ shifts_per_person: Number(event.target.value) })}
            />
          </div>
          {aiMode ? null : (
            <div className="space-y-1.5">
              <Label htmlFor="roster-consecutive">أقصى عدد أيام متتالية</Label>
              <Input
                id="roster-consecutive"
                type="number"
                min={1}
                max={31}
                value={draft.max_consecutive}
                onChange={(event) => patch({ max_consecutive: Number(event.target.value) })}
              />
            </div>
          )}
          {aiMode ? null : (
            <div className="space-y-1.5">
              <Label htmlFor="roster-max-code">أقصى شفتات من نفس النوع للشخص</Label>
              <Input
                id="roster-max-code"
                type="number"
                min={1}
                max={31}
                value={draft.max_per_code || 8}
                onChange={(event) => patch({ max_per_code: Number(event.target.value) })}
              />
            </div>
          )}
        </div>
        {aiMode ? (
          <p className="rounded-xl bg-secondary px-3 py-2 text-[10px] font-bold leading-relaxed text-secondary-foreground">
            الذكاء الاصطناعي هو اللي يوزّع، والحدود دي ثابتة: أقصى 3 أيام عمل في الأسبوع الواحد، وممنوع شفت
            صباحي بعد نايت. ومسموح للشخص ياخد لحد 11 شفت من النوع الواحد عشان رغبته تتحقق — بس مش كل شفتاته
            نوع واحد. باقي التوازن هو بيظبطه بنفسه عشان يلبي أكبر قدر من الرغبات.
          </p>
        ) : (
          <p className="text-[10px] leading-relaxed text-muted-foreground">
            يعني مفيش شخص ياخد أكتر من {draft.max_per_code || 8} شفت من نفس الرمز في الشهر، إلا لو سمحت له
            من صفحة الأشخاص.
          </p>
        )}

        <label className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-xs font-bold">
          <input
            type="checkbox"
            checked={draft.rest_after_night !== false}
            onChange={(event) => patch({ rest_after_night: event.target.checked })}
            className="h-4 w-4 accent-[hsl(var(--accent))]"
          />
          بعد النايت: ممنوع صباحي في اليوم التالي (النايت ورا النايت مسموح)
        </label>
      </div>

      <div className="space-y-2 rounded-3xl border border-border bg-card p-4 shadow-card">
        <h3 className="font-heading text-sm font-extrabold text-primary">الإجازة الأسبوعية</h3>
        <div className="flex flex-wrap gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-full text-[11px]"
            onClick={() => patch({ weekend_days: [5] })}
          >
            الجمعة فقط
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-full text-[11px]"
            onClick={() => patch({ weekend_days: [5, 6] })}
          >
            الجمعة والسبت
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-full text-[11px]"
            onClick={() => patch({ weekend_days: [6] })}
          >
            السبت فقط
          </Button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {WEEKDAY_NAMES.map((name, weekday) => {
            const active = (draft.weekend_days || []).map(Number).includes(weekday);
            return (
              <button
                key={name}
                type="button"
                onClick={() => toggleWeekend(weekday)}
                className={cn(
                  'rounded-full border px-2.5 py-1 text-[11px] font-bold transition',
                  active
                    ? 'border-accent bg-accent/10 text-accent'
                    : 'border-border text-muted-foreground'
                )}
              >
                {name}
              </button>
            );
          })}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="roster-weekend-effect">أثر الإجازة على التغطية</Label>
          <select
            id="roster-weekend-effect"
            value={draft.weekend_effect}
            onChange={(event) => patch({ weekend_effect: event.target.value })}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            {EFFECTS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {draft.weekend_effect === 'reduced' ? (
            <CountsRow
              value={draft.weekend_coverage}
              codes={codes}
              onChange={(key, value) => setCounts('weekend_coverage', key, value)}
            />
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label>التغطية في الأيام العادية</Label>
          <CountsRow
            value={draft.default_coverage}
            codes={codes}
            onChange={(key, value) => setCounts('default_coverage', key, value)}
          />
        </div>
      </div>

      <div className="space-y-2 rounded-3xl border border-border bg-card p-4 shadow-card">
        <div className="flex items-center justify-between">
          <h3 className="font-heading text-sm font-extrabold text-primary">إجازات رسمية إضافية</h3>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-full text-[11px]"
            onClick={() =>
              patch({
                holidays: [
                  ...(draft.holidays || []),
                  { date: '', effect: 'none', coverage: {} },
                ],
              })
            }
          >
            <Plus className="me-1 h-3 w-3" />
            إضافة تاريخ
          </Button>
        </div>
        {(draft.holidays || []).length === 0 ? (
          <p className="text-[11px] text-muted-foreground">مفيش إجازات رسمية مضافة.</p>
        ) : null}
        {(draft.holidays || []).map((holiday, index) => (
          <div key={`holiday-${index}`} className="rounded-2xl border border-border p-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Input
                type="date"
                value={holiday.date || ''}
                onChange={(event) => setHoliday(index, { date: event.target.value })}
                className="w-40"
              />
              <select
                value={holiday.effect || 'none'}
                onChange={(event) => setHoliday(index, { effect: event.target.value })}
                className="flex-1 rounded-md border border-input bg-background px-2 py-2 text-xs"
              >
                {EFFECTS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="text-destructive"
                aria-label="حذف الإجازة"
                onClick={() =>
                  patch({ holidays: (draft.holidays || []).filter((_, position) => position !== index) })
                }
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
            {holiday.effect === 'reduced' ? (
              <CountsRow
                value={holiday.coverage}
                codes={codes}
                compact
                onChange={(key, value) =>
                  setHoliday(index, {
                    coverage: { ...(holiday.coverage || {}), [key]: Math.max(0, Number(value) || 0) },
                  })
                }
              />
            ) : null}
          </div>
        ))}
      </div>

      <RosterCoverage draft={draft} setDraft={setDraft} peopleCount={peopleCount} calendar={calendar} />

      <Button
        type="button"
        className="w-full rounded-full"
        disabled={busy}
        onClick={() => onSave(draft)}
      >
        {busy ? <Loader2 className="me-1.5 h-4 w-4 animate-spin" /> : <Save className="me-1.5 h-4 w-4" />}
        حفظ الإعدادات والتغطية
      </Button>
    </div>
  );
}