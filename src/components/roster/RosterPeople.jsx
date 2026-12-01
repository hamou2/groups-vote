import React, { useEffect, useState } from 'react';
import { Loader2, Plus, Save, Sparkles, Trash2, UserPlus } from 'lucide-react';
import DateChips from '@/components/roster/DateChips';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { codesOf, maxPerCodeOf } from '@/lib/roster';
import { cn } from '@/lib/utils';
import { parseNoteWishes } from '@/lib/wishText';

export default function RosterPeople({ scheduleId, people, settings, calendar, busy, onSave }) {
  const [draft, setDraft] = useState(people);
  const [manualName, setManualName] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [participants, setParticipants] = useState([]);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [note, setNote] = useState('');
  const codes = codesOf(settings);
  const maxPerCode = maxPerCodeOf(settings);

  useEffect(() => {
    setDraft(people);
  }, [people]);

  const patchPerson = (index, changes) =>
    setDraft(draft.map((person, position) => (position === index ? { ...person, ...changes } : person)));

  const addPerson = (person) => setDraft([...draft, person]);

  const openPicker = async () => {
    setPickerOpen(true);
    if (participants.length) return;
    setPickerLoading(true);
    const res = await api.adminData('participants', {});
    const list = (res && (res.participants || res.items || res.rows)) || [];
    setParticipants(list);
    setPickerLoading(false);
  };

  const parseWishes = async () => {
    if (!pasteText.trim()) return;
    setParsing(true);
    setNote('');
    const res = await api.roster('parseWishes', { schedule_id: scheduleId, text: pasteText });
    setParsing(false);
    if (!res || res.error || !Array.isArray(res.people)) {
      setNote((res && res.error) || 'تعذّر تحليل النص، جرّب تاني.');
      return;
    }
    // التحليل بيضيف على اللي مكتوب قبل كده، مش بيمسحه.
    const mergeDates = (current, added) =>
      Array.from(
        new Set([
          ...(Array.isArray(current) ? current : []),
          ...(Array.isArray(added) ? added : []),
        ])
      );
    const mergeNote = (current, added) => {
      const base = String(current || '').trim();
      const extra = String(added || '').trim();
      if (!extra) return base;
      if (!base) return extra;
      if (base.includes(extra)) return base;
      return `${base} · ${extra}`.slice(0, 500);
    };

    const next = [...draft];
    res.people.forEach((parsed) => {
      const index = next.findIndex(
        (person) => String(person.name).trim() === String(parsed.name).trim()
      );
      const current = index >= 0 ? next[index] : {};
      const changes = {
        leave_dates: mergeDates(current.leave_dates, parsed.leave_dates),
        avoid_dates: mergeDates(current.avoid_dates, parsed.avoid_dates),
        prefer_dates: mergeDates(current.prefer_dates, parsed.prefer_dates),
        preferred_shift: current.preferred_shift || parsed.preferred_shift || '',
        note: mergeNote(current.note, parsed.note),
      };
      if (index >= 0) next[index] = { ...next[index], ...changes };
      else next.push({ name: parsed.name, priority: 'normal', prev_satisfaction: 0, ...changes });
    });
    setDraft(next);
    setPasteText('');
    setNote(`اتضافت رغبات ${res.people.length} شخص للرغبات المكتوبة — راجعها قبل الحفظ.`);
  };

  return (
    <div className="space-y-3">
      <div className="space-y-2 rounded-3xl border border-border bg-card p-4 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-heading text-sm font-extrabold text-primary">الأشخاص ({draft.length})</h3>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-full text-[11px]"
            onClick={openPicker}
          >
            <UserPlus className="me-1.5 h-3.5 w-3.5" />
            أضف من المشاركين
          </Button>
        </div>

        {pickerOpen ? (
          <div className="max-h-56 space-y-1 overflow-y-auto rounded-2xl border border-border p-2">
            {pickerLoading ? (
              <p className="flex items-center gap-1.5 p-2 text-[11px] text-muted-foreground">
                <Loader2 className="h-3 w-3 animate-spin" /> بنجيب المشاركين…
              </p>
            ) : participants.length === 0 ? (
              <p className="p-2 text-[11px] text-muted-foreground">مفيش مشاركين مسجلين في الجروب.</p>
            ) : (
              participants.map((participant) => {
                const name = participant.full_name || participant.name || '';
                const exists = draft.some((person) => person.name === name);
                return (
                  <button
                    key={participant.id || name}
                    type="button"
                    disabled={exists}
                    onClick={() =>
                      addPerson({
                        participant_id: participant.id || '',
                        name,
                        priority: 'normal',
                        prev_satisfaction: 0,
                        preferred_shift: '',
                        note: '',
                        leave_dates: [],
                        avoid_dates: [],
                        prefer_dates: [],
                      })
                    }
                    className={cn(
                      'flex w-full items-center justify-between rounded-xl px-2 py-1.5 text-[11px] font-bold transition',
                      exists ? 'text-muted-foreground/50' : 'hover:bg-secondary'
                    )}
                  >
                    <span>{name}</span>
                    <span>{exists ? 'مضاف' : <Plus className="h-3 w-3" />}</span>
                  </button>
                );
              })
            )}
          </div>
        ) : null}

        <div className="flex gap-1.5">
          <Input
            value={manualName}
            onChange={(event) => setManualName(event.target.value)}
            placeholder="أو اكتب اسم يدوي"
            maxLength={80}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-full"
            disabled={!manualName.trim()}
            onClick={() => {
              addPerson({
                name: manualName.trim(),
                priority: 'normal',
                prev_satisfaction: 0,
                preferred_shift: '',
                note: '',
                leave_dates: [],
                avoid_dates: [],
                prefer_dates: [],
              });
              setManualName('');
            }}
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      <div className="space-y-2 rounded-3xl border border-border bg-card p-4 shadow-card">
        <h3 className="flex items-center gap-1.5 font-heading text-sm font-extrabold text-primary">
          <Sparkles className="h-4 w-4 text-accent" />
          لصق الرغبات كنص عربي حر
        </h3>
        <textarea
          value={pasteText}
          onChange={(event) => setPasteText(event.target.value)}
          rows={3}
          placeholder="مثال: طارق مسافر يوم 3 ومش بحب السهر، هبة تفضل يوم 10 ونايت…"
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        />
        <Button
          type="button"
          size="sm"
          className="rounded-full text-[11px]"
          disabled={parsing || !pasteText.trim()}
          onClick={parseWishes}
        >
          {parsing ? <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> : <Sparkles className="me-1.5 h-3.5 w-3.5" />}
          تحليل النص بالذكاء الاصطناعي
        </Button>
        {note ? <p className="text-[11px] font-bold text-accent">{note}</p> : null}
      </div>

      {draft.map((person, index) => (
        <div key={person.id || `person-${index}`} className="space-y-2 rounded-3xl border border-border bg-card p-3 shadow-card">
          <div className="flex items-center gap-1.5">
            <Input
              value={person.name}
              onChange={(event) => patchPerson(index, { name: event.target.value })}
              className="flex-1 font-bold"
              maxLength={80}
              placeholder="اسم الشخص"
            />
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="text-destructive"
              aria-label="حذف الشخص"
              onClick={() => setDraft(draft.filter((_, position) => position !== index))}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <div className="space-y-1">
              <Label className="text-[10px]">الأولوية</Label>
              <select
                value={person.priority || 'normal'}
                onChange={(event) => patchPerson(index, { priority: event.target.value })}
                className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-xs"
              >
                <option value="normal">عادي</option>
                <option value="high">عالي</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-[10px]">رضا الشهر الماضي %</Label>
              <Input
                type="number"
                min={0}
                max={100}
                value={person.prev_satisfaction || 0}
                onChange={(event) =>
                  patchPerson(index, { prev_satisfaction: Number(event.target.value) })
                }
                className="h-9"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px]">شفت مفضّل</Label>
              <select
                value={person.preferred_shift || ''}
                onChange={(event) => patchPerson(index, { preferred_shift: event.target.value })}
                className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-xs"
              >
                <option value="">بدون</option>
                {codes.map((code) => (
                  <option key={code.key} value={code.key}>
                    {code.key} — {code.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 rounded-xl border border-border px-2 py-1.5 text-[11px] font-bold">
            <input
              type="checkbox"
              checked={Boolean(person.is_expat)}
              onChange={(event) => patchPerson(index, { is_expat: event.target.checked })}
              className="h-4 w-4 accent-[hsl(var(--accent))]"
            />
            مغترب — أيامه بلوك ورا بعض (من غير حد أسبوعي ولا حد أيام متتالية)
          </label>
          <label className="flex items-center gap-2 rounded-xl border border-border px-2 py-1.5 text-[11px] font-bold">
            <input
              type="checkbox"
              checked={Boolean(person.allow_extra_shifts)}
              onChange={(event) =>
                patchPerson(index, { allow_extra_shifts: event.target.checked })
              }
              className="h-4 w-4 accent-[hsl(var(--accent))]"
            />
            مسموح له بأكثر من {maxPerCode} شفت من نفس النوع ({codes.map((code) => code.key).join(' / ')})
          </label>
          <DateChips
            label="إجازة معتمدة / لا أستطيع (إلزامي)"
            dates={person.leave_dates}
            onChange={(dates) => patchPerson(index, { leave_dates: dates })}
          />
          <DateChips
            label="أيام يفضّلها"
            dates={person.prefer_dates}
            onChange={(dates) => patchPerson(index, { prefer_dates: dates })}
          />
          <DateChips
            label="أيام يتجنبها"
            dates={person.avoid_dates}
            onChange={(dates) => patchPerson(index, { avoid_dates: dates })}
          />
          <Input
            value={person.note || ''}
            onChange={(event) => patchPerson(index, { note: event.target.value })}
            placeholder="ملاحظة حرة بالعربي أو رموز زي L1 L2 N15"
            maxLength={500}
          />
          {(() => {
            const shiftDays = parseNoteWishes(person.note, calendar || []).shiftDays || {};
            const entries = Object.keys(shiftDays)
              .map((date) => {
                const item = (calendar || []).find((entry) => entry.date === date);
                return item ? { day: item.day, code: shiftDays[date] } : null;
              })
              .filter(Boolean)
              .sort((a, b) => a.day - b.day);
            if (!entries.length) return null;
            return (
              <p className="text-[10px] font-bold text-accent">
                فهمنا شفتات محددة:{' '}
                {entries.map((entry) => `يوم ${entry.day} ${entry.code}`).join(' · ')}
              </p>
            );
          })()}
          <p className="text-[10px] leading-relaxed text-muted-foreground">
            الكلام الحر بيتحلّل تلقائيًا (أرقام الأيام، «من 5 إلى 8»، أسماء الأيام، صباحي/نايت) وأي صيغة تربط
            اليوم بالشفت: L1 أو 1-L أو «1 لونج» أو «1 نايت» = اليوم ده بالشفت ده. وبيتلبّى بعد القواعد وقبل
            رغبات القوائم.
          </p>
        </div>
      ))}

      <Button type="button" className="w-full rounded-full" disabled={busy} onClick={() => onSave(draft)}>
        {busy ? <Loader2 className="me-1.5 h-4 w-4 animate-spin" /> : <Save className="me-1.5 h-4 w-4" />}
        حفظ الأشخاص والرغبات
      </Button>
    </div>
  );
}