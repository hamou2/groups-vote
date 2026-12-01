import React from 'react';
import { Trash2, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const blankPerson = (name) => ({
  name,
  priority: 'normal',
  prev_satisfaction: 0,
  preferred_shift: '',
  note: '',
  leave_dates: [],
  avoid_dates: [],
  prefer_dates: [],
});

export default function SetupPeopleCard({ people, setPeople, maxPerCode = 8, codes = [] }) {
  const [bulk, setBulk] = React.useState('');

  const patchPerson = (index, changes) =>
    setPeople(people.map((person, position) => (position === index ? { ...person, ...changes } : person)));

  const setCount = (value) => {
    const target = Math.max(0, Math.min(60, Number(value) || 0));
    if (target === people.length) return;
    if (target < people.length) {
      setPeople(people.slice(0, target));
      return;
    }
    const next = [...people];
    while (next.length < target) next.push(blankPerson(''));
    setPeople(next);
  };

  const addNames = (names) => {
    const next = [...people];
    names.forEach((item) => {
      const clean = String(item || '').trim().slice(0, 80);
      if (!clean || next.some((person) => person.name === clean)) return;
      next.push(blankPerson(clean));
    });
    setPeople(next);
  };

  const addBulk = () => {
    addNames(bulk.split(/[\n,،]+/));
    setBulk('');
  };

  return (
    <section className="space-y-3 rounded-3xl border border-border bg-card p-4 shadow-card">
      <div className="flex items-center gap-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-[11px] font-extrabold text-primary-foreground">
          2
        </span>
        <h3 className="font-heading text-sm font-extrabold text-primary">
          الأشخاص والرغبات ({people.length})
        </h3>
      </div>

      <div className="space-y-1">
        <Label className="text-[11px]">الجدول ده لكام شخص؟</Label>
        <Input
          type="number"
          min={0}
          max={60}
          value={people.length}
          onChange={(event) => setCount(event.target.value)}
          className="w-24 text-center font-bold"
        />
      </div>

      <div className="space-y-1.5">
        <Label className="text-[11px]">أو الصق الأسماء (اسم في كل سطر)</Label>
        <textarea
          value={bulk}
          onChange={(event) => setBulk(event.target.value)}
          rows={3}
          placeholder={'أحمد علي\nمريم إبراهيم\nهبة أحمد'}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        />
        <Button
          type="button"
          size="sm"
          className="rounded-full text-[11px]"
          disabled={!bulk.trim()}
          onClick={addBulk}
        >
          <UserPlus className="me-1 h-3 w-3" />
          إضافة الأسماء
        </Button>
      </div>

      {people.length === 0 ? (
        <p className="text-[11px] text-muted-foreground">حدّد العدد أو ضيف أسماء الأشخاص الأول.</p>
      ) : null}

      {people.map((person, index) => (
        <div key={person.id || `person-${index}`} className="space-y-2 rounded-2xl border border-border p-2.5">
          <div className="flex items-center gap-1.5">
            <Input
              value={person.name}
              onChange={(event) => patchPerson(index, { name: event.target.value })}
              className="flex-1 font-bold"
              maxLength={80}
              placeholder={`اسم الشخص ${index + 1}`}
            />
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="text-destructive"
              aria-label="حذف الشخص"
              onClick={() => setPeople(people.filter((_, position) => position !== index))}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
          <div className="space-y-1">
            <Label className="text-[10px]">رغباته وملاحظاته — اكتبها بنفسك</Label>
            <textarea
              value={person.note || ''}
              onChange={(event) => patchPerson(index, { note: event.target.value })}
              rows={2}
              maxLength={500}
              placeholder="مثال: عايز راحة يوم 5 و6، مش بحب النايت، يفضّل الصباحي م، مسافر آخر الشهر"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs leading-5"
            />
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
              onChange={(event) => patchPerson(index, { allow_extra_shifts: event.target.checked })}
              className="h-4 w-4 accent-[hsl(var(--accent))]"
            />
            مسموح له بأكثر من {maxPerCode} شفت من نفس النوع
            {codes.length ? ` (${codes.join(' / ')})` : ''}
          </label>
        </div>
      ))}
    </section>
  );
}