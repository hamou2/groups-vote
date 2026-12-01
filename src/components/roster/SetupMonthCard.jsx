import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { WEEKDAY_NAMES, daysInMonth } from '@/lib/roster';
import { cn } from '@/lib/utils';

const PRESETS = [
  { label: 'الجمعة فقط', days: [5] },
  { label: 'الجمعة والسبت', days: [5, 6] },
  { label: 'السبت فقط', days: [6] },
];

export default function SetupMonthCard({ schedule, draft, setDraft, calendar, codes }) {
  const realDays = daysInMonth(schedule.year, schedule.month);
  const weekend = (draft.weekend_days || []).map(Number);
  const holidays = draft.holidays || [];
  const aiMode = Boolean(draft.flexibility && draft.flexibility.mode === 'ai');
  const patch = (changes) => setDraft({ ...draft, ...changes });

  const toggleDay = (weekday) =>
    patch({
      weekend_days: weekend.includes(weekday)
        ? weekend.filter((day) => day !== weekday)
        : [...weekend, weekday].sort(),
    });

  const isPreset = (days) =>
    days.length === weekend.length && days.every((day) => weekend.includes(day));

  const setCount = (key, value) =>
    patch({
      default_coverage: {
        ...(draft.default_coverage || {}),
        [key]: Math.max(0, Math.min(60, Number(value) || 0)),
      },
    });

  return (
    <section className="space-y-3 rounded-3xl border border-border bg-card p-4 shadow-card">
      <div className="flex items-center gap-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-[11px] font-extrabold text-primary-foreground">
          1
        </span>
        <h3 className="font-heading text-sm font-extrabold text-primary">الشهر وأيامه والعطلات</h3>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="setup-days">عدد أيام الشهر</Label>
          <Input
            id="setup-days"
            type="number"
            min={1}
            max={realDays}
            value={draft.days_count || calendar.length}
            onChange={(event) =>
              patch({ days_count: Math.max(1, Math.min(realDays, Number(event.target.value) || realDays)) })
            }
          />
          <p className="text-[10px] text-muted-foreground">
            {schedule.month}/{schedule.year} فيه {realDays} يوم — الجدول هيطلع بـ{calendar.length} يوم.
          </p>
        </div>
        <div className="space-y-1">
          <Label htmlFor="setup-shifts">عدد الشفتات لكل شخص</Label>
          <Input
            id="setup-shifts"
            type="number"
            min={1}
            max={31}
            value={draft.shifts_per_person}
            onChange={(event) => patch({ shifts_per_person: Math.max(1, Number(event.target.value) || 1) })}
          />
          <p className="text-[10px] text-muted-foreground">الأساسي 12 شفت — بيتطبق على كل شخص بالظبط.</p>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label>الإجازة الأسبوعية</Label>
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => patch({ weekend_days: preset.days })}
              className={cn(
                'rounded-full border px-3 py-1 text-[11px] font-bold transition',
                isPreset(preset.days)
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border text-muted-foreground hover:bg-secondary'
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {WEEKDAY_NAMES.map((name, weekday) => (
            <button
              key={name}
              type="button"
              onClick={() => toggleDay(weekday)}
              className={cn(
                'rounded-full border px-2.5 py-1 text-[11px] font-bold transition',
                weekend.includes(weekday)
                  ? 'border-accent bg-accent/10 text-accent'
                  : 'border-border text-muted-foreground'
              )}
            >
              {name}
            </button>
          ))}
        </div>
        <p className="text-[10px] text-muted-foreground">
          أيام العطلة الأسبوعية مش هتاخد شفتات (تغطية صفر) إلا لو غيّرتها من «الإعدادات المتقدمة».
        </p>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label>إجازات رسمية</Label>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-full text-[11px]"
            onClick={() => patch({ holidays: [...holidays, { date: '', effect: 'none', coverage: {} }] })}
          >
            <Plus className="me-1 h-3 w-3" />
            إضافة تاريخ
          </Button>
        </div>
        {holidays.length === 0 ? (
          <p className="text-[10px] text-muted-foreground">مفيش إجازات رسمية — ضيف التواريخ اللي مش هيكون فيها شفتات.</p>
        ) : null}
        <div className="flex flex-wrap gap-1.5">
          {holidays.map((holiday, index) => (
            <div key={`holiday-${index}`} className="flex items-center gap-1">
              <Input
                type="date"
                value={holiday.date || ''}
                onChange={(event) =>
                  patch({
                    holidays: holidays.map((item, position) =>
                      position === index ? { ...item, date: event.target.value, effect: 'none' } : item
                    ),
                  })
                }
                className="w-36"
              />
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="text-destructive"
                aria-label="حذف الإجازة"
                onClick={() => patch({ holidays: holidays.filter((_, position) => position !== index) })}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      </div>

      {aiMode ? (
        <p className="rounded-xl bg-secondary px-3 py-2 text-[10px] font-bold leading-relaxed text-secondary-foreground">
          في وضع التوزيع بالذكاء الاصطناعي الحدود ثابتة: أقصى 3 أيام عمل في الأسبوع الواحد، وممنوع شفت صباحي
          بعد نايت. ومسموح للشخص ياخد لحد 11 شفت من النوع الواحد (بس مش 12 كلهم نوع واحد) — مفيش قيد تختاره
          أنت.
        </p>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2">
        {aiMode ? null : (
          <div className="space-y-1">
            <Label htmlFor="setup-consecutive">أقصى أيام متتالية</Label>
            <Input
              id="setup-consecutive"
              type="number"
              min={1}
              max={31}
              value={draft.max_consecutive}
              onChange={(event) => patch({ max_consecutive: Math.max(1, Number(event.target.value) || 1) })}
            />
          </div>
        )}
        <label className="flex items-end gap-2 rounded-xl border border-border px-3 py-2 text-[11px] font-bold">
          <input
            type="checkbox"
            checked={draft.rest_after_night !== false}
            onChange={(event) => patch({ rest_after_night: event.target.checked })}
            className="h-4 w-4 accent-[hsl(var(--accent))]"
          />
          ممنوع صباحي بعد النايت (نايت ورا نايت مسموح)
        </label>
      </div>

      <div className="space-y-1">
        <Label>عدد الشفتات المطلوبة في اليوم العادي</Label>
        <div className="flex flex-wrap gap-2">
          {codes.map((code) => (
            <label key={code.key} className="flex items-center gap-1.5 text-[11px] font-bold">
              <span className="font-mono text-primary">{code.key}</span>
              <span className="text-muted-foreground">{code.name}</span>
              <input
                type="number"
                min={0}
                max={60}
                value={(draft.default_coverage || {})[code.key] || 0}
                onChange={(event) => setCount(code.key, event.target.value)}
                className="w-14 rounded-md border border-input bg-background px-1 py-0.5 text-center"
              />
            </label>
          ))}
        </div>
      </div>
    </section>
  );
}