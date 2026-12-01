import React, { useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';

export default function DeleteAccountCard({ token, onDeleted }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const remove = async () => {
    setError('');
    setBusy(true);
    try {
      const data = await api.participant('deleteAccount', { token: token() });
      if (data && data.deleted) {
        onDeleted();
      } else {
        setError((data && data.error) || 'تعذّر حذف الحساب، جرّب تاني.');
      }
    } catch (err) {
      setError('تعذّر الاتصال بالسيرفر، حاول تاني.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 rounded-2xl border border-dashed border-destructive/40 bg-destructive/5 p-3">
      <p className="flex items-center gap-1.5 text-[11px] font-bold text-destructive">
        <Trash2 className="h-3.5 w-3.5" />
        حذف الحساب نهائيًا
      </p>
      <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
        حسابك هيتشال من قايمة المشاركين عند المسؤول، وكل حجوزاتك في التصويتات هتتلغي ومقاعدها هتتاح
        لغيرك. الخطوة دي مالهاش رجوع.
      </p>
      {error ? <p className="mt-2 text-[11px] font-semibold text-destructive">{error}</p> : null}

      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button type="button" size="sm" variant="outline" className="mt-2 rounded-full text-destructive">
            <Trash2 className="me-1.5 h-3.5 w-3.5" />
            حذف حسابي
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>متأكد إنك عايز تحذف حسابك؟</AlertDialogTitle>
            <AlertDialogDescription>
              هيتم حذف بياناتك وكل حجوزاتك نهائيًا، وهتختفي من قايمة المشاركين عند المسؤول. مش هتقدر
              ترجع الحساب تاني بعد الحذف.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>إلغاء</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={busy}
              onClick={(event) => {
                event.preventDefault();
                remove();
              }}
            >
              {busy ? <Loader2 className="me-1.5 h-4 w-4 animate-spin" /> : null}
              نعم، احذف حسابي
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}