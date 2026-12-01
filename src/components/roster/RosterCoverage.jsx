import React from 'react';
import { RefreshCw, Wand2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  WEEKDAY_NAMES,
  buildCoverage,
  codesOf,
  coverageTotal,
  feasibility,
  suggestCoverage,
} from '@/lib/roster';
import { cn } from '@/lib/utils';

export default function RosterCoverage({ draft, setDraft, peopleCount, calendar }) {
  const codes = codesOf(draft);
  const check = feasibility(draft.coverage || {}, peopleCount, draft);

  const setDay = (day, key, value) => {
    const coverage = { ...(draft.coverage || {}) };
    const row = { ...(coverage[String(day)] || {}) };
    row[key] = Math.max(0, Math.min(60, Number(value) || 0));
    coverage[String(day)] = row;
    setDraft({ ...draft, coverage });
  };

  return (
    <div className="space-y-3 rounded-3xl border border-border bg-card p-4 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-heading text-sm font-extrabold text-primary">جدول التغطية اليومية</h3>
        <div className="flex flex-wrap gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-full text-[11px]"
            onClick={() => setDraft({ ...draft, coverage: buildCoverage(draft, calendar) })}
          >
            <RefreshCw className="me-1.5 h-3.5 w-3.5" />
            توليد من القواعد
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-full text-[11px]"
            onClick={() =>
              setDraft({
                ...draft,
                coverage: suggestCoverage(draft.coverage || {}, draft, check.required),
              })
            }
          >
            <Wand2 className="me-1.5 h-3.5 w-3.5" />
            اقتراح توزيع تلقائي
          </Button>
        </div>
      </div>

      <div
        className={cn(
          'flex flex-wrap items-center gap-3 rounded-2xl px-3 py-2 text-[11px] font-bold',
          check.ok ? 'bg-success/10 text-success' : 'bg-destructive/10 text-destructive'
        )}
      >
        <span>المطلوب: {check.required} شفت</span>
        <span>المتاح: {check.available}</span>
        <span>الفرق: {check.diff > 0 ? `+${check.diff}` : check.diff}</span>
        <span>{check.ok ? 'مظبوط ✓' : 'مش متساوي — لازم يتساوى قبل التوليد'}</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-center text-[11px]">
          <thead>
            <tr>
              <th className="sticky start-0 z-10 bg-card px-2 py-1 text-start font-extrabold text-primary">
                اليوم
              </th>
              {calendar.map((item) => (
                <th key={item.day} className="min-w-[46px] px-1 py-1 font-bold text-muted-foreground">
                  <span className="block">{item.day}</span>
                  <span className="block text-[9px] font-semibold opacity-70">
                    {WEEKDAY_NAMES[item.weekday].replace('ال', '')}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {codes.map((code) => (
              <tr key={code.key}>
                <th className="sticky start-0 z-10 bg-card px-2 py-1 text-start">
                  <span
                    className="rounded-md px-1.5 py-0.5 font-mono text-[11px] font-extrabold text-white"
                    style={{ backgroundColor: code.color }}
                  >
                    {code.key}
                  </span>
                </th>
                {calendar.map((item) => (
                  <td key={item.day} className="px-0.5 py-0.5">
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={(draft.coverage || {})[String(item.day)]?.[code.key] || 0}
                      onChange={(event) => setDay(item.day, code.key, event.target.value)}
                      className="w-10 rounded-md border border-input bg-background px-1 py-1 text-center text-[11px]"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-muted-foreground">
        إجمالي التغطية الحالية: {coverageTotal(draft.coverage || {})} شفت. أي يوم تغطيته صفر هيفضل فاضي
        في الجدول.
      </p>
    </div>
  );
}