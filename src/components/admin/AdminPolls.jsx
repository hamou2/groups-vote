import React, { useState } from 'react';
import { Copy, Crown, Download, Eye, Loader2, Pencil, Plus, Power, Trash2 } from 'lucide-react';
import AdminSeatDialog from '@/components/admin/AdminSeatDialog';
import PollPreview from '@/components/admin/PollPreview';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { api } from '@/lib/api';
import { formatDateTime, monthYearLabel } from '@/lib/format';
import { statusLabel } from '@/lib/pollStatus';

export default function AdminPolls({
  polls,
  loading,
  onCreate,
  onEdit,
  onDuplicate,
  onToggleStatus,
  onExport,
  onDelete,
  onSeatChanged,
  busyId,
}) {
  const [preview, setPreview] = useState(null);
  const [seatPoll, setSeatPoll] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const openPreview = async (poll) => {
    setPreview({ ...poll, departments: [] });
    const data = await api.adminPolls('get', { poll_id: poll.id });
    if (data && data.poll) setPreview(data.poll);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-heading text-base font-extrabold text-primary">إدارة التصويتات</h2>
          <p className="text-[11px] text-muted-foreground">
            أنشئ تصويت شهري، عدّل المواعيد والسعات، أو انسخ تصويت قديم.
          </p>
        </div>
        <Button type="button" size="sm" className="rounded-full" onClick={onCreate}>
          <Plus className="me-1.5 h-4 w-4" />
          إنشاء تصويت جديد
        </Button>
      </div>

      {loading && !polls.length ? (
        <div className="h-32 animate-pulse rounded-3xl bg-muted" />
      ) : !polls.length ? (
        <div className="rounded-3xl border border-dashed border-border bg-card p-8 text-center">
          <p className="font-heading text-sm font-extrabold text-primary">مفيش تصويتات لسه</p>
          <p className="mt-1 text-xs text-muted-foreground">
            ابدأ بإنشاء تصويت جديد وحدد الأقسام والسعات والمواعيد.
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {polls.map((poll) => (
            <li
              key={poll.id}
              className="rounded-3xl border border-border bg-card p-4 shadow-card"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-extrabold text-primary">{poll.title}</p>
                  <p className="mt-0.5 text-[11px] font-semibold text-muted-foreground">
                    {monthYearLabel(poll.month, poll.year)} · {poll.departments_count} أقسام ·{' '}
                    {poll.total_reserved} / {poll.total_capacity} مقعد
                  </p>
                  <p className="mt-0.5 text-[10px] text-muted-foreground">
                    {formatDateTime(poll.start_at, poll.timezone)} ←{' '}
                    {formatDateTime(poll.end_at, poll.timezone)}
                  </p>
                  {poll.admin_seat ? (
                    <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-bold text-accent">
                      <Crown className="h-3 w-3" />
                      مقعد المسؤول: {poll.admin_seat}
                    </p>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {poll.visibility === 'private' ? (
                    <span className="rounded-full bg-muted px-2.5 py-1 text-[10px] font-bold text-muted-foreground">
                      خاص{poll.group ? ` · ${poll.group}` : ''}
                    </span>
                  ) : null}
                  <span className="rounded-full bg-secondary px-2.5 py-1 text-[10px] font-bold text-secondary-foreground">
                    {statusLabel(poll.status)}
                  </span>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="outline" className="rounded-full" onClick={() => onEdit(poll.id)}>
                  <Pencil className="me-1.5 h-3.5 w-3.5" />
                  تعديل
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="rounded-full"
                  onClick={() => openPreview(poll)}
                >
                  <Eye className="me-1.5 h-3.5 w-3.5" />
                  معاينة
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="rounded-full"
                  onClick={() => onDuplicate(poll.id)}
                  disabled={busyId === poll.id}
                >
                  {busyId === poll.id ? (
                    <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Copy className="me-1.5 h-3.5 w-3.5" />
                  )}
                  نسخ
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="rounded-full"
                  onClick={() => onToggleStatus(poll)}
                  disabled={busyId === poll.id}
                >
                  <Power className="me-1.5 h-3.5 w-3.5" />
                  {poll.stored_status === 'draft'
                    ? 'نشر'
                    : poll.stored_status === 'scheduled'
                      ? 'إغلاق التصويت'
                      : 'إعادة للنشر'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="rounded-full"
                  onClick={() => setSeatPoll(poll)}
                >
                  <Crown className="me-1.5 h-3.5 w-3.5" />
                  مقعد المسؤول
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="rounded-full"
                  onClick={() => onExport(poll.id)}
                >
                  <Download className="me-1.5 h-3.5 w-3.5" />
                  تصدير CSV
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => setDeleteTarget(poll)}
                  disabled={busyId === poll.id}
                >
                  <Trash2 className="me-1.5 h-3.5 w-3.5" />
                  حذف
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={Boolean(preview)} onOpenChange={(open) => (open ? null : setPreview(null))}>
        <DialogContent className="max-w-lg" dir="rtl">
          <DialogHeader>
            <DialogTitle>معاينة التصويت</DialogTitle>
          </DialogHeader>
          {preview ? <PollPreview poll={preview} /> : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(seatPoll)}
        onOpenChange={(open) => (open ? null : setSeatPoll(null))}
      >
        <DialogContent className="max-w-lg" dir="rtl">
          <DialogHeader>
            <DialogTitle>مقعد المسؤول</DialogTitle>
          </DialogHeader>
          {seatPoll ? (
            <AdminSeatDialog pollId={seatPoll.id} onChanged={onSeatChanged} />
          ) : null}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => (open ? null : setDeleteTarget(null))}
      >
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>حذف التصويت؟</AlertDialogTitle>
            <AlertDialogDescription>
              هيتم حذف «{deleteTarget ? deleteTarget.title : ''}» مع كل أقسامه وحجوزاته نهائيًا،
              ومش هينفع ترجّعه تاني.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                const target = deleteTarget;
                setDeleteTarget(null);
                if (target && onDelete) onDelete(target.id);
              }}
            >
              حذف نهائي
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}