import React from 'react';
import { Eye, Loader2, Plus, Save, Trash2, X } from 'lucide-react';
import PollPreview from '@/components/admin/PollPreview';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { isoToZonedInput, zonedInputToIso } from '@/lib/datetime';
import { monthName } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

function buildInitial(initial) {
  const timezone = initial ? initial.timezone : 'Africa/Cairo';
  return {
    title: initial ? initial.title : '',
    month: initial ? initial.month : new Date().getMonth() + 1,
    year: initial ? initial.year : new Date().getFullYear(),
    timezone,
    start: initial ? isoToZonedInput(initial.start_at, timezone) : '',
    end: initial ? isoToZonedInput(initial.end_at, timezone) : '',
    visibility: initial && initial.visibility === 'private' ? 'private' : 'public',
    results_public: initial ? initial.results_public : true,
    capacities_visible: initial ? initial.capacities_visible : true,
    instructions: initial ? initial.instructions : '',
    departments:
      initial && initial.departments && initial.departments.length
        ? initial.departments.map((department) => ({
            id: department.id,
            name: department.name,
            description: department.description || '',
            icon: department.icon || '',
            capacity: department.capacity,
          }))
        : [{ name: '', description: '', icon: '', capacity: 5 }],
  };
}

export default function PollEditor({ initial, onCancel, onSaved }) {
  const [form, setForm] = React.useState(() => buildInitial(initial));
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState('');
  const [previewOpen, setPreviewOpen] = React.useState(false);

  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const setDepartment = (index, key, value) =>
    setForm((prev) => {
      const departments = prev.departments.map((department, i) =>
        i === index ? { ...department, [key]: value } : department
      );
      return { ...prev, departments };
    });

  const addDepartment = () =>
    setForm((prev) => ({
      ...prev,
      departments: [
        ...prev.departments,
        { name: '', description: '', icon: '', capacity: 5 },
      ],
    }));

  const removeDepartment = (index) =>
    setForm((prev) => ({
      ...prev,
      departments: prev.departments.filter((_, i) => i !== index),
    }));

  const buildPayload = (status) => ({
    id: initial ? initial.id : '',
    title: form.title,
    month: Number(form.month),
    year: Number(form.year),
    timezone: form.timezone,
    start_at: zonedInputToIso(form.start, form.timezone),
    end_at: zonedInputToIso(form.end, form.timezone),
    visibility: form.visibility,
    results_public: form.results_public,
    capacities_visible: form.capacities_visible,
    instructions: form.instructions,
    status,
    departments: form.departments.map((department, index) => ({
      id: department.id,
      name: department.name,
      description: department.description,
      icon: department.icon,
      capacity: Number(department.capacity),
      order: index,
    })),
  });

  const save = async (status) => {
    setError('');
    setBusy(status);
    try {
      const data = await api.adminPolls('save', { poll: buildPayload(status) });
      if (data && data.ok) {
        if (onSaved) onSaved(data.poll);
      } else {
        setError((data && data.error) || 'تعذّر حفظ التصويت.');
      }
    } catch (err) {
      setError('تعذّر الاتصال بالسيرفر، حاول تاني.');
    } finally {
      setBusy('');
    }
  };

  const previewPoll = {
    title: form.title,
    month: form.month,
    year: form.year,
    timezone: form.timezone,
    start_at: zonedInputToIso(form.start, form.timezone),
    end_at: zonedInputToIso(form.end, form.timezone),
    instructions: form.instructions,
    results_public: form.results_public,
    capacities_visible: form.capacities_visible,
    status: initial ? initial.stored_status : 'draft',
    departments: form.departments,
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-base font-extrabold text-primary">
          {initial ? 'تعديل التصويت' : 'إنشاء تصويت جديد'}
        </h2>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel} className="rounded-full">
          <X className="me-1.5 h-4 w-4" />
          إلغاء
        </Button>
      </div>

      <div className="space-y-3 rounded-3xl border border-border bg-card p-4 shadow-card">
        <div className="space-y-1.5">
          <Label htmlFor="poll-title">عنوان التصويت</Label>
          <Input
            id="poll-title"
            value={form.title}
            onChange={(event) => setField('title', event.target.value)}
            placeholder={`تصويت أقسام شهر ${form.month}`}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="poll-month">الشهر</Label>
            <select
              id="poll-month"
              value={form.month}
              onChange={(event) => setField('month', Number(event.target.value))}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((month) => (
                <option key={month} value={month}>
                  {monthName(month)}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="poll-year">السنة</Label>
            <Input
              id="poll-year"
              type="number"
              value={form.year}
              onChange={(event) => setField('year', Number(event.target.value))}
              min={2000}
              max={2100}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="poll-tz">المنطقة الزمنية</Label>
            <Input
              id="poll-tz"
              value={form.timezone}
              onChange={(event) => setField('timezone', event.target.value)}
              dir="ltr"
              placeholder="Africa/Cairo"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="poll-start">بداية التصويت</Label>
            <Input
              id="poll-start"
              type="datetime-local"
              value={form.start}
              onChange={(event) => setField('start', event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="poll-end">نهاية التصويت</Label>
            <Input
              id="poll-end"
              type="datetime-local"
              value={form.end}
              onChange={(event) => setField('end', event.target.value)}
            />
          </div>
        </div>
        <p className="text-[11px] text-muted-foreground">
          المواعيد بتتفسر بتوقيت المنطقة الزمنية اللي فوق، والسيرفر هو اللي بيفتح ويقفل التصويت.
        </p>

        <div className="space-y-1.5">
          <Label htmlFor="poll-instructions">تعليمات (اختياري)</Label>
          <textarea
            id="poll-instructions"
            value={form.instructions}
            onChange={(event) => setField('instructions', event.target.value)}
            rows={2}
            maxLength={2000}
            placeholder="الأسبقية للي يحجز الأول، والأماكن محدودة."
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          />
        </div>

        <div className="space-y-1.5">
          <Label>مشاهدة التصويت</Label>
          <p className="-mt-0.5 text-[11px] text-muted-foreground">
            زي ماتش كورة: فيه ناس بتتفرج بس من غير ما تشارك — وده اللي بتحدده من هنا.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {[
              { value: 'public', label: 'عام', hint: 'الكل يتفرج على التصويت (الافتراضي)' },
              { value: 'private', label: 'خاص', hint: 'جروبك بس اللي يتفرج على التصويت' },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setField('visibility', option.value)}
                className={cn(
                  'rounded-xl border px-3 py-2 text-start transition',
                  form.visibility === option.value
                    ? 'border-accent bg-accent/10 text-primary'
                    : 'border-border text-muted-foreground hover:border-accent/50'
                )}
              >
                <span className="block text-xs font-extrabold">{option.label}</span>
                <span className="mt-0.5 block text-[10px] font-semibold opacity-70">
                  {option.hint}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <label className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-xs font-bold text-foreground">
            <input
              type="checkbox"
              checked={form.results_public}
              onChange={(event) => setField('results_public', event.target.checked)}
              className="h-4 w-4 accent-[hsl(var(--accent))]"
            />
            النتائج معروضة للزوار
          </label>
          <label className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-xs font-bold text-foreground">
            <input
              type="checkbox"
              checked={form.capacities_visible}
              onChange={(event) => setField('capacities_visible', event.target.checked)}
              className="h-4 w-4 accent-[hsl(var(--accent))]"
            />
            السعات ظاهرة قبل بداية التصويت
          </label>
        </div>
      </div>

      <div className="space-y-2 rounded-3xl border border-border bg-card p-4 shadow-card">
        <div className="flex items-center justify-between">
          <h3 className="font-heading text-sm font-extrabold text-primary">الأقسام والسعات</h3>
          <Button type="button" size="sm" variant="outline" onClick={addDepartment} className="rounded-full">
            <Plus className="me-1.5 h-3.5 w-3.5" />
            إضافة قسم
          </Button>
        </div>

        {form.departments.map((department, index) => (
          <div key={department.id || `dept-${index}`} className="rounded-2xl border border-border p-3">
            <div className="grid gap-2 sm:grid-cols-[1fr_5rem_4rem_2.5rem]">
              <div className="space-y-1.5">
                <Label htmlFor={`dept-name-${index}`}>اسم القسم</Label>
                <Input
                  id={`dept-name-${index}`}
                  value={department.name}
                  onChange={(event) => setDepartment(index, 'name', event.target.value)}
                  placeholder="قسم الأطفال"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`dept-capacity-${index}`}>السعة</Label>
                <Input
                  id={`dept-capacity-${index}`}
                  type="number"
                  min={1}
                  max={500}
                  value={department.capacity}
                  onChange={(event) => setDepartment(index, 'capacity', event.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`dept-icon-${index}`}>أيقونة</Label>
                <Input
                  id={`dept-icon-${index}`}
                  value={department.icon}
                  onChange={(event) => setDepartment(index, 'icon', event.target.value)}
                  placeholder="🏥"
                  maxLength={4}
                />
              </div>
              <div className="flex items-end">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => removeDepartment(index)}
                  aria-label="حذف القسم"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="mt-2 space-y-1.5">
              <Label htmlFor={`dept-desc-${index}`}>وصف (اختياري)</Label>
              <Input
                id={`dept-desc-${index}`}
                value={department.description}
                onChange={(event) => setDepartment(index, 'description', event.target.value)}
                placeholder="وصف قصير للقسم"
                maxLength={300}
              />
            </div>
          </div>
        ))}
      </div>

      {error ? (
        <p className="rounded-xl bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          className="rounded-full"
          onClick={() => save('scheduled')}
          disabled={Boolean(busy)}
        >
          {busy === 'scheduled' ? (
            <Loader2 className="me-1.5 h-4 w-4 animate-spin" />
          ) : (
            <Save className="me-1.5 h-4 w-4" />
          )}
          حفظ ونشر (جدولة)
        </Button>
        <Button
          type="button"
          variant="outline"
          className="rounded-full"
          onClick={() => save('draft')}
          disabled={Boolean(busy)}
        >
          {busy === 'draft' ? <Loader2 className="me-1.5 h-4 w-4 animate-spin" /> : null}
          حفظ كمسودة
        </Button>
        <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
          <DialogTrigger asChild>
            <Button type="button" variant="ghost" className="rounded-full">
              <Eye className="me-1.5 h-4 w-4" />
              معاينة
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg" dir="rtl">
            <DialogHeader>
              <DialogTitle>معاينة التصويت</DialogTitle>
            </DialogHeader>
            <PollPreview poll={previewPoll} />
          </DialogContent>
        </Dialog>
      </div>
      <p className="text-[11px] text-muted-foreground">
        المسودة مش بتظهر للزوار. لما تحفظ وتنشر، التصويت يفتح ويقفل تلقائيًا حسب المواعيد.
      </p>
    </div>
  );
}