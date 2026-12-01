import React, { useState } from 'react';
import { CalendarRange, Copy, Loader2, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

const MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

export default function RosterList({
  schedules,
  trash,
  loading,
  busy,
  error,
  onCreate,
  onOpen,
  onDelete,
  onRestore,
  onPurge,
}) {
  const today = new Date();
  const [open, setOpen] = useState(false);
  const [confirmId, setConfirmId] = useState('');
  const [confirmPurgeId, setConfirmPurgeId] = useState('');
  const [form, setForm] = useState({
    month: today.getMonth() + 1,
    year: today.getFullYear(),
    department: '',
    copy_from: '',
  });

  const submit = () => {
    onCreate({ ...form, copy_from: form.copy_from || undefined });
    setOpen(false);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-3xl border border-border bg-card p-4 shadow-card">
        <span className="grid h-10 w-10 place-items-center rounded-2xl bg-accent/15 text-accent">
          <CalendarRange className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-sm font-extrabold text-primary">مولّد جدول النوبتجيات</h2>
          <p className="text-[11px] text-muted-foreground">
            جداول جروبك بس، وكل تعديل بيتسجل في سجل الإجراءات.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          className="rounded-full"
          onClick={() => setOpen((prev) => !prev)}
        >
          {open ? <X className="me-1.5 h-3.5 w-3.5" /> : <Plus className="me-1.5 h-3.5 w-3.5" />}
          {open ? 'إلغاء' : 'جدول جديد'}
        </Button>
      </div>

      {open ? (
        <div className="space-y-3 rounded-3xl border border-border bg-card p-4 shadow-card">
          <div className="grid gap-2 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="roster-month">الشهر</Label>
              <select
                id="roster-month"
                value={form.month}
                onChange={(event) => setForm({ ...form, month: Number(event.target.value) })}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                {MONTHS.map((name, index) => (
                  <option key={name} value={index + 1}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="roster-year">السنة</Label>
              <Input
                id="roster-year"
                type="number"
                min={2020}
                max={2100}
                value={form.year}
                onChange={(event) => setForm({ ...form, year: Number(event.target.value) })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="roster-department">اسم القسم</Label>
              <Input
                id="roster-department"
                value={form.department}
                onChange={(event) => setForm({ ...form, department: event.target.value })}
                placeholder="قسم الأطفال"
                maxLength={80}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="roster-copy">نسخ إعدادات وأشخاص من جدول سابق (اختياري)</Label>
            <select
              id="roster-copy"
              value={form.copy_from}
              onChange={(event) => setForm({ ...form, copy_from: event.target.value })}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="">بدون نسخ</option>
              {schedules.map((item) => (
                <option key={item.id} value={item.id}>
                  {MONTHS[(item.month || 1) - 1]} {item.year} — {item.department || 'بدون قسم'}
                </option>
              ))}
            </select>
          </div>
          <Button
            type="button"
            className="w-full rounded-full"
            disabled={busy === 'create'}
            onClick={submit}
          >
            {busy === 'create' ? <Loader2 className="me-1.5 h-4 w-4 animate-spin" /> : null}
            إنشاء الجدول
          </Button>
        </div>
      ) : null}

      {error ? (
        <p className="rounded-2xl bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="h-32 animate-pulse rounded-3xl bg-muted" />
      ) : schedules.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-border bg-card p-6 text-center text-xs text-muted-foreground">
          مفيش جداول محفوظة لسه. ابدأ بـ«جدول جديد».
        </p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {schedules.map((item) => (
            <div key={item.id} className="rounded-3xl border border-border bg-card p-3 shadow-card">
              <div className="flex items-start gap-2">
                <button
                  type="button"
                  onClick={() => onOpen(item.id)}
                  className="min-w-0 flex-1 text-start"
                >
                  <p className="truncate font-heading text-sm font-extrabold text-primary">
                    {MONTHS[(item.month || 1) - 1]} {item.year}
                  </p>
                  <p className="truncate text-[11px] font-semibold text-muted-foreground">
                    {item.department || 'بدون قسم'} · جروب {item.group}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5',
                        item.status === 'approved'
                          ? 'bg-success/10 text-success'
                          : 'bg-warning/10 text-warning'
                      )}
                    >
                      {item.status === 'approved' ? 'معتمد' : 'مسودة'}
                    </span>
                    <span className="rounded-full bg-accent/10 px-2 py-0.5 text-accent">
                      رضا حقيقي {item.overall_satisfaction || 0}%
                    </span>
                  </p>
                </button>
                <div className="flex flex-col gap-1">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label="نسخ الجدول"
                    disabled={busy === item.id}
                    onClick={() =>
                      onCreate({
                        month: item.month,
                        year: item.year,
                        department: item.department,
                        copy_from: item.id,
                      })
                    }
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                  {confirmId === item.id ? (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="text-destructive"
                      aria-label="تأكيد الحذف"
                      disabled={busy === item.id}
                      onClick={() => {
                        setConfirmId('');
                        onDelete(item.id);
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="حذف الجدول"
                      onClick={() => setConfirmId(item.id)}
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  )}
                </div>
              </div>
              {confirmId === item.id ? (
                <p className="mt-1 text-[10px] font-bold text-destructive">
                  اضغط أيقونة السلة تاني للتأكيد — الجدول هيروح لسلة المحذوفات 30 يوم.
                </p>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {trash.length ? (
        <div className="rounded-3xl border border-border bg-card p-3">
          <p className="text-[11px] font-bold text-muted-foreground">سلة المحذوفات (30 يوم)</p>
          <div className="mt-2 space-y-1.5">
            {trash.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-2xl bg-muted/60 px-3 py-2"
              >
                <span className="text-[11px] font-semibold text-muted-foreground">
                  {MONTHS[(item.month || 1) - 1]} {item.year} — {item.department || 'بدون قسم'}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="rounded-full text-[11px]"
                    disabled={busy === item.id}
                    onClick={() => onRestore(item.id)}
                  >
                    <RotateCcw className="me-1 h-3 w-3" />
                    استرجاع
                  </Button>
                  {confirmPurgeId === item.id ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      className="rounded-full text-[11px]"
                      disabled={busy === item.id}
                      onClick={() => {
                        setConfirmPurgeId('');
                        onPurge(item.id);
                      }}
                    >
                      <Trash2 className="me-1 h-3 w-3" />
                      تأكيد الحذف النهائي
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="rounded-full text-[11px] text-destructive"
                      disabled={busy === item.id}
                      onClick={() => setConfirmPurgeId(item.id)}
                    >
                      <Trash2 className="me-1 h-3 w-3" />
                      حذف نهائي
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}