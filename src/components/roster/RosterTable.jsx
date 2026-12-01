import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  LayoutGrid,
  Loader2,
  Lock,
  LockOpen,
  RefreshCw,
  Save,
  ShieldCheck,
  Undo2,
  Wand2,
} from 'lucide-react';
import RosterCalendar from '@/components/roster/RosterCalendar';
import RosterExport from '@/components/roster/RosterExport';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  WEEKDAY_NAMES,
  codesOf,
  dayPlan,
  overallSatisfaction,
  satisfactionMap,
  validateRoster,
  wishStats,
} from '@/lib/roster';
import { printElementImage } from '@/lib/rosterImage';
import { cn } from '@/lib/utils';

export default function RosterTable({
  schedule,
  people,
  settings,
  calendar,
  coverage,
  feasibility,
  generating,
  busy,
  onGenerate,
  onCancelGenerate,
  onSave,
  onStatus,
  onLogExport,
  onGoSettings,
  onGoPeople,
}) {
  const [table, setTable] = useState(schedule.schedule || {});
  const [locked, setLocked] = useState(schedule.locked_cells || []);
  const [history, setHistory] = useState([]);
  const [editing, setEditing] = useState(null);
  const [view, setView] = useState('table');
  const [dragFrom, setDragFrom] = useState(null);
  const [plainCapture, setPlainCapture] = useState(null);
  const tableRef = useRef(null);

  const approved = schedule.status === 'approved';
  const codes = codesOf(settings);
  const colorOf = {};
  codes.forEach((code) => {
    colorOf[code.key] = code.color;
  });

  useEffect(() => {
    setTable(schedule.schedule || {});
    setLocked(schedule.locked_cells || []);
    setHistory([]);
  }, [schedule.id, schedule.generated_at, schedule.status]);

  const errors = useMemo(
    () => validateRoster({ schedule: table, people, coverage, settings, calendar }),
    [table, people, coverage, settings, calendar]
  );
  const satisfaction = useMemo(
    () => satisfactionMap({ schedule: table, people, calendar }),
    [table, people, calendar]
  );
  const overall = overallSatisfaction(satisfaction);
  const wishStatsMap = useMemo(() => {
    const map = {};
    people.forEach((person) => {
      map[person.id] = wishStats(person, table[person.id] || {}, calendar);
    });
    return map;
  }, [people, table, calendar]);
  const hasWishes = people.some((person) => (wishStatsMap[person.id] || {}).total > 0);

  const dayMismatch = {};
  calendar.forEach((item) => {
    const need = coverage[String(item.day)] || {};
    const have = {};
    codes.forEach((code) => {
      have[code.key] = 0;
    });
    people.forEach((person) => {
      const code = (table[person.id] || {})[String(item.day)];
      if (code && have[code] !== undefined) have[code] += 1;
    });
    dayMismatch[item.day] = codes.some(
      (code) => have[code.key] !== (Number(need[code.key]) || 0)
    );
  });

  const applyChange = (personId, day, code) => {
    setHistory((prev) => [...prev.slice(-19), { table, locked }]);
    setTable((prev) => {
      const next = { ...prev };
      const row = { ...(next[personId] || {}) };
      if (code) row[String(day)] = code;
      else delete row[String(day)];
      next[personId] = row;
      return next;
    });
  };

  const moveShift = ({ personId, fromDay, toDay, code }) => {
    if (approved || locked.includes(`${personId}:${toDay}`)) return;
    setHistory((prev) => [...prev.slice(-19), { table, locked }]);
    setTable((prev) => {
      const row = { ...(prev[personId] || {}) };
      const fromCode = row[String(fromDay)];
      if (!fromCode) return prev;
      const toCode = row[String(toDay)];
      row[String(toDay)] = code;
      if (fromDay !== toDay) {
        if (toCode) row[String(fromDay)] = toCode;
        else delete row[String(fromDay)];
      }
      return { ...prev, [personId]: row };
    });
  };

  const dropOn = (toPersonId, toDay) => {
    const from = dragFrom;
    setDragFrom(null);
    if (!from || approved) return;
    if (from.personId === toPersonId && from.day === toDay) return;
    if (locked.includes(`${toPersonId}:${toDay}`)) return;
    setHistory((prev) => [...prev.slice(-19), { table, locked }]);
    setTable((prev) => {
      const fromCode = (prev[from.personId] || {})[String(from.day)];
      if (!fromCode) return prev;
      const next = { ...prev };
      const toRow = { ...(next[toPersonId] || {}) };
      const fromRow = { ...(next[from.personId] || {}) };
      const toCode = toRow[String(toDay)];
      toRow[String(toDay)] = fromCode;
      if (toCode) fromRow[String(from.day)] = toCode;
      else delete fromRow[String(from.day)];
      next[toPersonId] = toRow;
      next[from.personId] = fromRow;
      return next;
    });
  };

  const toggleLock = (personId, day) => {
    const key = `${personId}:${day}`;
    setLocked((prev) => (prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]));
  };

  const undo = () => {
    if (!history.length) return;
    const last = history[history.length - 1];
    setTable(last.table);
    setLocked(last.locked);
    setHistory((prev) => prev.slice(0, -1));
  };

  // طباعة الجدول كصورة بنفس شكل الشاشة: بنخفي الملاحظات والرضا لو المطلوب نسخة مبسّطة،
  // بنصوّر الجدول نفسه، وبعدها بنرجّع الأعمدة زي ما كانت.
  const printImage = async (plainVersion) => {
    setPlainCapture(plainVersion);
    await new Promise((resolve) => setTimeout(resolve, 150));
    try {
      await printElementImage({
        node: tableRef.current,
        title: `نوبتجيات ${schedule.month}/${schedule.year}`,
      });
    } finally {
      setPlainCapture(null);
    }
  };

  const plain = plainCapture === true;
  const payload = { schedule, people, calendar, table, codes, coverage, satisfaction };
  const canGenerate = feasibility.ok && people.length > 0 && !approved;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5 rounded-3xl border border-border bg-card p-3 shadow-card">
        <span
          className={cn(
            'rounded-full px-2.5 py-1 text-[11px] font-extrabold',
            approved ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'
          )}
        >
          {approved ? 'معتمد ومقفول' : 'مسودة'}
        </span>
        <span className="rounded-full bg-accent/10 px-2.5 py-1 text-[11px] font-bold text-accent">
          متوسط الرضا الحقيقي {hasWishes ? `${overall}%` : '—'}
        </span>
        <div className="flex rounded-full bg-secondary p-0.5">
          <button
            type="button"
            onClick={() => setView('table')}
            className={cn(
              'flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition',
              view === 'table'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-primary'
            )}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            جدول
          </button>
          <button
            type="button"
            onClick={() => setView('calendar')}
            className={cn(
              'flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition',
              view === 'calendar'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-primary'
            )}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            تقويم
          </button>
        </div>
        <div className="ms-auto flex flex-wrap gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-full text-[11px]"
            disabled={!canGenerate || generating}
            onClick={onGenerate}
          >
            {generating ? (
              <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Wand2 className="me-1.5 h-3.5 w-3.5" />
            )}
            {schedule.generated_at ? 'إعادة توليد' : 'توليد الجدول'}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-full text-[11px]"
            disabled={!history.length || approved}
            onClick={undo}
          >
            <Undo2 className="me-1.5 h-3.5 w-3.5" />
            تراجع
          </Button>
          <Button
            type="button"
            size="sm"
            className="rounded-full text-[11px]"
            disabled={busy === 'schedule' || approved}
            onClick={() => onSave(table, locked)}
          >
            {busy === 'schedule' ? (
              <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="me-1.5 h-3.5 w-3.5" />
            )}
            حفظ
          </Button>
          <Button
            type="button"
            size="sm"
            variant={approved ? 'outline' : 'secondary'}
            className="rounded-full text-[11px]"
            disabled={busy === 'status'}
            onClick={() => onStatus(approved ? 'draft' : 'approved')}
          >
            {busy === 'status' ? (
              <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <ShieldCheck className="me-1.5 h-3.5 w-3.5" />
            )}
            {approved ? 'إرجاع لمسودة' : 'اعتماد الجدول'}
          </Button>
        </div>
      </div>

      <RosterExport payload={payload} onLog={onLogExport} onPrintImage={printImage} />

      {generating ? (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-accent/10 px-3 py-2 text-[11px] font-bold text-accent">
          <Loader2 className="h-4 w-4 animate-spin" />
          بنولّد الجدول وبنراجع كل القواعد… استنى شوية.
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="ms-auto rounded-full text-[11px] text-destructive"
            onClick={onCancelGenerate}
          >
            إلغاء
          </Button>
        </div>
      ) : null}

      {!people.length ? (
        <button
          type="button"
          onClick={onGoPeople}
          className="w-full rounded-2xl border border-dashed border-warning/50 bg-warning/5 px-3 py-2 text-start text-[11px] font-bold text-warning"
        >
          ضيف الأشخاص والرغبات الأول عشان تقدر تولّد الجدول.
        </button>
      ) : null}

      {!feasibility.ok ? (
        <button
          type="button"
          onClick={onGoSettings}
          className="w-full rounded-2xl border border-dashed border-destructive/40 bg-destructive/5 px-3 py-2 text-start text-[11px] font-bold text-destructive"
        >
          التغطية مش متساوية: متاح {feasibility.available} ومطلوب {feasibility.required}. اضبط التغطية
          من الإعدادات قبل التوليد.
        </button>
      ) : null}

      {errors.length ? (
        <div className="rounded-2xl bg-destructive/10 px-3 py-2 text-[11px] font-semibold text-destructive">
          <p className="font-extrabold">{errors.length} مشكلة في الجدول:</p>
          <ul className="mt-1 list-inside list-disc space-y-0.5">
            {errors.slice(0, 6).map((item, index) => (
              <li key={`error-${index}`}>{item}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="rounded-2xl bg-success/10 px-3 py-2 text-[11px] font-bold text-success">
          كل القواعد الصارمة متحققة ✓
        </p>
      )}

      {view === 'table' ? (
        <p className="rounded-2xl bg-muted/60 px-3 py-2 text-[10px] font-semibold leading-relaxed text-muted-foreground">
          اسحب أي خلية شفت وانزلها على خلية تانية عشان تغيّر الشخص أو اليوم — لو الخلية اللي بتنزل عليها
          مليانة بيحصل تبديل تلقائي. أو اضغط على الخلية تختار الشفت يدويًا.
        </p>
      ) : null}

      {view === 'calendar' ? (
        <RosterCalendar
          table={table}
          people={people}
          calendar={calendar}
          coverage={coverage}
          codes={codes}
          settings={settings}
          locked={locked}
          approved={approved}
          onMove={moveShift}
        />
      ) : (
      <div className="overflow-x-auto rounded-3xl border border-border bg-card shadow-card">
        <table ref={tableRef} className="border-collapse bg-card text-center text-[10px]">
          <thead>
            <tr>
              <th className="sticky start-0 z-10 min-w-[7.5rem] bg-card px-2 py-1 text-start font-extrabold text-primary">
                الاسم
              </th>
              {plain ? null : (
                <th className="min-w-[5rem] bg-card px-1 py-1 font-bold text-muted-foreground">
                  ملاحظات
                </th>
              )}
              {calendar.map((item) => {
                const plan = dayPlan(item.date, item.weekday, settings);
                return (
                  <th
                    key={item.day}
                    className={cn(
                      'min-w-[30px] px-0.5 py-1 font-bold',
                      dayMismatch[item.day] ? 'bg-destructive/10 text-destructive' : 'text-muted-foreground',
                      plan.kind !== 'normal' ? 'bg-muted/60' : ''
                    )}
                  >
                    <span className="block">{item.day}</span>
                    <span className="block text-[8px] opacity-70">
                      {WEEKDAY_NAMES[item.weekday].replace('ال', '')}
                    </span>
                  </th>
                );
              })}
              {codes.map((code) => (
                <th key={code.key} className="min-w-[26px] px-0.5 py-1 font-mono text-primary">
                  {code.key}
                </th>
              ))}
              <th className="min-w-[30px] px-0.5 py-1 font-bold text-primary">Σ</th>
              {plain ? null : (
                <th className="min-w-[52px] px-0.5 py-1 font-bold text-accent">رضا حقيقي</th>
              )}
            </tr>
          </thead>
          <tbody>
            {people.map((person) => {
              const row = table[person.id] || {};
              const counts = {};
              codes.forEach((code) => {
                counts[code.key] = 0;
              });
              calendar.forEach((item) => {
                const code = row[String(item.day)];
                if (code && counts[code] !== undefined) counts[code] += 1;
              });
              const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
              const leaves = person.leave_dates || [];
              return (
                <tr key={person.id} className="border-t border-border/60">
                  <th className="sticky start-0 z-10 bg-card px-2 py-1 text-start text-[11px] font-bold text-primary">
                    {person.name}
                  </th>
                  {plain ? null : (
                    <td className="max-w-[5rem] truncate px-1 py-1 text-muted-foreground">
                      {person.note || ''}
                    </td>
                  )}
                  {calendar.map((item) => {
                    const code = row[String(item.day)];
                    const plan = dayPlan(item.date, item.weekday, settings);
                    const isLocked = locked.includes(`${person.id}:${item.day}`);
                    const violation = code && leaves.includes(item.date);
                    return (
                      <td
                        key={item.day}
                        onDragOver={(event) => {
                          if (dragFrom) event.preventDefault();
                        }}
                        onDrop={(event) => {
                          event.preventDefault();
                          dropOn(person.id, item.day);
                        }}
                        className={cn(
                          'px-0.5 py-0.5',
                          plan.kind !== 'normal' ? 'bg-muted/50' : '',
                          violation ? 'bg-destructive/20' : '',
                          dragFrom ? 'ring-1 ring-inset ring-accent/30' : ''
                        )}
                      >
                        <button
                          type="button"
                          disabled={approved}
                          draggable={!approved && Boolean(code) && !isLocked}
                          onDragStart={(event) => {
                            event.dataTransfer.effectAllowed = 'move';
                            setDragFrom({ personId: person.id, day: item.day });
                          }}
                          onDragEnd={() => setDragFrom(null)}
                          onClick={() => setEditing({ personId: person.id, day: item.day })}
                          className={cn(
                            'relative grid h-6 w-6 place-items-center rounded-md font-mono text-[10px] font-extrabold transition',
                            code ? 'text-white' : 'bg-secondary text-muted-foreground',
                            approved
                              ? 'cursor-not-allowed opacity-80'
                              : code
                                ? 'cursor-grab hover:opacity-80'
                                : 'hover:opacity-80'
                          )}
                          style={code ? { backgroundColor: colorOf[code] } : undefined}
                          title={`${person.name} — يوم ${item.day}`}
                        >
                          {code || '·'}
                          {isLocked ? (
                            <Lock className="absolute -top-1 -end-1 h-2.5 w-2.5 text-primary" />
                          ) : null}
                        </button>
                      </td>
                    );
                  })}
                  {codes.map((code) => (
                    <td key={code.key} className="px-0.5 py-1 font-bold text-primary">
                      {counts[code.key]}
                    </td>
                  ))}
                  <td className="px-0.5 py-1 font-extrabold text-primary">{total}</td>
                  {plain ? null : (
                  <td className="px-0.5 py-1">
                    {(() => {
                      const stats = wishStatsMap[person.id] || { items: [], met: 0, total: 0, percent: 0 };
                      const missed = stats.items
                        .filter((item) => !item.met)
                        .slice(0, 8)
                        .map((item) => item.label);
                      const tone = !stats.total
                        ? 'text-muted-foreground'
                        : stats.percent >= 75
                          ? 'text-success'
                          : stats.percent >= 50
                            ? 'text-warning'
                            : 'text-destructive';
                      return (
                        <span
                          className={cn('block font-extrabold leading-tight', tone)}
                          title={
                            stats.total
                              ? `${stats.met} من ${stats.total} رغبة اتحققت${
                                  missed.length ? ` — غير محققة: ${missed.join('، ')}` : ''
                                }`
                              : person.note
                                ? 'الرغبات مكتوبة كنص ومش محللة — استخدم «تحليل الرغبات» في صفحة الأشخاص'
                                : 'مفيش رغبات مكتوبة للشخص ده'
                          }
                        >
                          {stats.total ? `${stats.percent}%` : '—'}
                          <span className="block text-[8px] font-bold opacity-70">
                            {stats.total ? `${stats.met}/${stats.total}` : person.note ? 'نص' : 'بدون رغبات'}
                          </span>
                        </span>
                      );
                    })()}
                  </td>
                  )}
                </tr>
              );
            })}
            {codes.map((code) => (
              <tr key={`total-${code.key}`} className="border-t border-border/60 bg-muted/40">
                <th className="sticky start-0 z-10 bg-muted/40 px-2 py-1 text-start text-[10px] font-extrabold text-primary">
                  إجمالي {code.key}
                </th>
                {plain ? null : <td />}
                {calendar.map((item) => {
                  const need = Number(((coverage || {})[String(item.day)] || {})[code.key]) || 0;
                  const have = people.reduce(
                    (sum, person) =>
                      sum + ((table[person.id] || {})[String(item.day)] === code.key ? 1 : 0),
                    0
                  );
                  return (
                    <td
                      key={item.day}
                      className={cn(
                        'px-0.5 py-1 font-bold',
                        have === need ? 'text-muted-foreground' : 'bg-destructive/15 text-destructive'
                      )}
                    >
                      {have}/{need}
                    </td>
                  );
                })}
                <td colSpan={codes.length + (plain ? 1 : 2)} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}

      <p className="rounded-2xl bg-muted/60 px-3 py-2 text-[10px] font-semibold leading-relaxed text-muted-foreground">
        الرضا الحقيقي لكل شخص = الرغبات اللي اتحققت ÷ كل اللي كتبه (الإجازات المحفوظة، الأيام اللي
        فضّلها، الأيام اللي اتجنبها، والشفت المفضل لكل شفت). وممكن يطلع واطي لأن القواعد الصارمة
        والتغطية بتحكم — الأرقام الصغيرة (متحقق/الإجمالي) بتوضح عدد الرغبات اللي اتلبّت.
      </p>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-w-xs" dir="rtl">
          <DialogHeader>
            <DialogTitle className="text-sm">
              {editing ? `تغيير شيفت يوم ${editing.day}` : ''}
            </DialogTitle>
          </DialogHeader>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                applyChange(editing.personId, editing.day, '');
                setEditing(null);
              }}
              className="rounded-xl border border-border px-3 py-2 text-xs font-bold text-muted-foreground"
            >
              راحة
            </button>
            {codes.map((code) => (
              <button
                key={code.key}
                type="button"
                onClick={() => {
                  applyChange(editing.personId, editing.day, code.key);
                  setEditing(null);
                }}
                className="rounded-xl px-3 py-2 text-xs font-extrabold text-white"
                style={{ backgroundColor: code.color }}
              >
                {code.key} — {code.name}
              </button>
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            className="mt-2 w-full rounded-full text-[11px]"
            onClick={() => {
              toggleLock(editing.personId, editing.day);
              setEditing(null);
            }}
          >
            {locked.includes(`${editing?.personId}:${editing?.day}`) ? (
              <LockOpen className="me-1.5 h-3.5 w-3.5" />
            ) : (
              <Lock className="me-1.5 h-3.5 w-3.5" />
            )}
            {locked.includes(`${editing?.personId}:${editing?.day}`)
              ? 'فتح الخلية لإعادة التوليد'
              : 'قفل الخلية (تفضل زي ما هي عند إعادة التوليد)'}
          </Button>
          <p className="text-[10px] text-muted-foreground">
            المجاميع والتحقق بيتحدّثوا لحظيًا بعد أي تغيير.
          </p>
        </DialogContent>
      </Dialog>

      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="rounded-full text-[11px] text-muted-foreground"
        onClick={onGenerate}
        disabled={!canGenerate || generating}
      >
        <RefreshCw className="me-1.5 h-3.5 w-3.5" />
        إعادة توليد مع الحفاظ على الخلايا المقفولة
      </Button>
    </div>
  );
}