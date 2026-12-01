import React, { useEffect, useState } from 'react';
import { Loader2, Trash2, Users } from 'lucide-react';
import ParticipantAvatar from '@/components/ParticipantAvatar';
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
import { Checkbox } from '@/components/ui/checkbox';
import { api } from '@/lib/api';
import { groupLabel } from '@/lib/groups';
import { formatClock, formatDate } from '@/lib/format';

export default function AdminParticipants() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [removeReservations, setRemoveReservations] = useState(true);
  const [busyId, setBusyId] = useState('');

  const handleDelete = async () => {
    const target = deleteTarget;
    setDeleteTarget(null);
    if (!target) return;
    setBusyId(target.id);
    const data = await api.adminData('deleteParticipant', {
      participant_id: target.id,
      remove_reservations: removeReservations,
    });
    setBusyId('');
    setRemoveReservations(true);
    if (data && data.deleted) {
      setRows((prev) => prev.filter((row) => row.id !== target.id));
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      const data = await api.adminData('participants', {});
      if (active) {
        setRows((data && data.participants) || []);
        setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-3xl border border-border bg-card p-6 text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span className="text-xs font-semibold">بنحمّل المشاركين…</span>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-heading text-base font-extrabold text-primary">
          <Users className="h-4 w-4 text-accent" />
          المشاركون المسجلون
        </h2>
        <span className="rounded-full bg-secondary px-2.5 py-1 text-[10px] font-bold text-secondary-foreground">
          {rows.length}
        </span>
      </div>

      {!rows.length ? (
        <div className="rounded-3xl border border-dashed border-border bg-card p-8 text-center">
          <p className="text-xs text-muted-foreground">لسه مفيش مشاركين مسجلين.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {rows.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-card"
            >
              <ParticipantAvatar
                size="md"
                name={row.full_name}
                gender={row.gender}
                photoUrl={row.photo_url}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-extrabold text-primary">{row.full_name}</p>
                {row.personal_code ? (
                  <p className="mt-0.5 text-[10px] font-bold text-accent">
                    الكود الشخصي:{' '}
                    <span className="font-mono tracking-widest text-primary" dir="ltr">
                      {row.personal_code}
                    </span>
                  </p>
                ) : null}
                <p className="text-[10px] text-muted-foreground">
                  {groupLabel(row.group)} · {row.gender === 'female' ? 'أنثى' : 'ذكر'} · مسجّل من{' '}
                  {formatDate(row.created_date)}
                </p>
              </div>
              <div className="w-full sm:w-auto sm:max-w-xs">
                {row.reservations.length ? (
                  <ul className="space-y-0.5">
                    {row.reservations.map((reservation, index) => (
                      <li
                        key={`${row.id}-${index}`}
                        className="flex items-center justify-between gap-2 rounded-lg bg-secondary/70 px-2 py-1 text-[10px] font-bold text-secondary-foreground"
                      >
                        <span className="truncate">
                          {reservation.department_name} · {reservation.poll_title}
                        </span>
                        <span className="shrink-0 font-mono" dir="ltr">
                          {formatClock(reservation.reserved_at)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[10px] text-muted-foreground">مفيش حجوزات.</p>
                )}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-full border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => setDeleteTarget(row)}
                disabled={busyId === row.id}
              >
                {busyId === row.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                حذف
              </Button>
            </li>
          ))}
        </ul>
      )}

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => (open ? null : setDeleteTarget(null))}
      >
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>حذف المشارك؟</AlertDialogTitle>
            <AlertDialogDescription>
              حساب «{deleteTarget ? deleteTarget.full_name : ''}» هيتنقل لسلة المحذوفات لمدة 30
              يوم، وتقدر ترجعه في أي وقت من تبويب «سلة المحذوفات».
            </AlertDialogDescription>
            <label className="flex items-start gap-2.5 rounded-2xl bg-secondary/70 p-3 text-[11px] font-bold text-secondary-foreground">
              <Checkbox
                checked={removeReservations}
                onCheckedChange={(value) => setRemoveReservations(Boolean(value))}
                className="mt-0.5"
              />
              <span>
                احذف حجوزاته كمان
                <span className="mt-0.5 block text-[10px] font-normal leading-relaxed text-muted-foreground">
                  المقاعد اللي حاجزها هتتحرر للمشاركين التانيين. لو سبتها، الحجز هيفضل محجوز باسم
                  «مشارك».
                </span>
              </span>
            </label>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDelete}
            >
              نقل للسلة
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}