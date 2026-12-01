import React, { useState } from 'react';
import { Lock, LockOpen, Loader2 } from 'lucide-react';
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
import { groupLabel } from '@/lib/groups';
import { cn } from '@/lib/utils';

export default function AdminRegistrationCard({ open, group, busy, onToggle }) {
  const [confirming, setConfirming] = useState(false);
  const isOpen = open !== false;

  return (
    <div className="rounded-3xl border border-border bg-card p-4 shadow-card">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={cn(
            'grid h-9 w-9 place-items-center rounded-2xl',
            isOpen ? 'bg-accent/15 text-accent' : 'bg-destructive/10 text-destructive'
          )}
        >
          {isOpen ? <LockOpen className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-sm font-extrabold text-primary">تسجيل الجروب</h2>
          <p className="text-[11px] font-semibold text-muted-foreground">
            {group ? `جروب ${groupLabel(group)}` : 'جروبك'} ·{' '}
            {isOpen ? 'التسجيل مفتوح لأي حد جديد' : 'التسجيل مقفول، محدش غريب يقدر يسجل'}
          </p>
        </div>
        <span
          className={cn(
            'rounded-full px-2.5 py-1 text-[10px] font-extrabold',
            isOpen ? 'bg-accent/15 text-accent' : 'bg-destructive/10 text-destructive'
          )}
        >
          {isOpen ? 'مفتوح' : 'مقفول'}
        </span>
      </div>

      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
        لما جروبك يكتمل، اقفل التسجيل عشان محدش غريب يخش. الحسابات المسجلة بتفضل شغالة عادي.
      </p>

      <button
        type="button"
        disabled={busy}
        onClick={() => {
          if (isOpen) setConfirming(true);
          else onToggle(true);
        }}
        className={cn(
          'mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold transition disabled:opacity-60',
          isOpen
            ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
            : 'bg-primary text-primary-foreground hover:bg-primary/90'
        )}
      >
        {busy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : isOpen ? (
          <Lock className="h-3.5 w-3.5" />
        ) : (
          <LockOpen className="h-3.5 w-3.5" />
        )}
        {isOpen ? 'اقفل التسجيل' : 'افتح التسجيل'}
      </button>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>تقفل التسجيل في جروبك؟</AlertDialogTitle>
            <AlertDialogDescription>
              أي حد جديد هيحاول يسجل في {group ? `جروب ${groupLabel(group)}` : 'جروبك'} هيظهرله إن
              التسجيل مقفول. الحسابات والحجوزات الحالية مش هتتأثر، وتقدر تفتحه تاني في أي وقت.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirming(false);
                onToggle(false);
              }}
            >
              أيوه، اقفل التسجيل
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}