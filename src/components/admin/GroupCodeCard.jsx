import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, KeyRound, Loader2, Share2 } from 'lucide-react';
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
import { groupLabel } from '@/lib/groups';

export default function GroupCodeCard({ group, code, busy, onChange }) {
  const [copied, setCopied] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [qr, setQr] = useState('');

  const joinUrl = code
    ? `${window.location.origin}/profile?join=${encodeURIComponent(code)}`
    : '';

  useEffect(() => {
    if (!joinUrl) {
      setQr('');
      return;
    }
    let active = true;
    QRCode.toDataURL(joinUrl, { margin: 1, width: 260 })
      .then((url) => {
        if (active) setQr(url);
      })
      .catch(() => {
        if (active) setQr('');
      });
    return () => {
      active = false;
    };
  }, [joinUrl]);

  const copy = async (value, key) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      setTimeout(() => setCopied(''), 2000);
    } catch (error) {
      /* clipboard unavailable */
    }
  };

  const share = async () => {
    const text = `كود دخول ${groupLabel(group)} في Groups vote: ${code}\nأو افتح اللينك مباشرة:\n${joinUrl}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'كود دخول الجروب', text });
        return;
      } catch (error) {
        /* user cancelled */
      }
    }
    copy(text, 'share');
  };

  return (
    <div className="rounded-3xl border border-border bg-card p-4 shadow-card">
      <div className="flex flex-wrap items-center gap-2">
        <span className="grid h-9 w-9 place-items-center rounded-2xl bg-accent/15 text-accent">
          <KeyRound className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-sm font-extrabold text-primary">كود دخول الجروب</h2>
          <p className="text-[11px] font-semibold text-muted-foreground">
            {group ? `جروب ${groupLabel(group)}` : 'جروبك'} · الكود شرط التسجيل
          </p>
        </div>
      </div>

      {code ? (
        <>
          <div className="mt-3 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-accent/40 bg-accent/5 p-3 sm:flex-row">
            {qr ? (
              <img
                src={qr}
                alt="كود دخول الجروب"
                className="h-40 w-40 shrink-0 rounded-xl bg-white p-1.5"
              />
            ) : null}
            <div className="min-w-0 flex-1 text-center sm:text-start">
              <code
                dir="ltr"
                className="block font-mono text-lg font-extrabold tracking-[0.18em] text-primary"
              >
                {code}
              </code>
              <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                المشارك يفتح اللينك بكاميرا الموبايل، فيفتحله التسجيل والجروب والكود متسجلين جاهزين
                — أو يكتب الكود بنفسه.
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-full"
              onClick={() => copy(code, 'code')}
            >
              {copied === 'code' ? (
                <Check className="me-1.5 h-3.5 w-3.5" />
              ) : (
                <Copy className="me-1.5 h-3.5 w-3.5" />
              )}
              نسخ الكود
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-full"
              onClick={() => copy(joinUrl, 'link')}
            >
              {copied === 'link' ? (
                <Check className="me-1.5 h-3.5 w-3.5" />
              ) : (
                <Copy className="me-1.5 h-3.5 w-3.5" />
              )}
              نسخ اللينك
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-full"
              onClick={share}
            >
              <Share2 className="me-1.5 h-3.5 w-3.5" />
              مشاركة
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="rounded-full text-muted-foreground"
              disabled={busy}
              onClick={() => setConfirming(true)}
            >
              {busy ? <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> : null}
              تغيير الكود
            </Button>
          </div>

          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            ابعته لأعضاء جروبك على واتساب أو تليجرام أو أي تطبيق، أو اعرض الكود قدامهم. محدش هيعرف
            يسجل في الجروب من غير الكود ده.
          </p>
        </>
      ) : (
        <>
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            لسه مفيش كود للجروب ده. اعمل كود واحد، وهيتولّد معاه لينك جاهز تبعته بيه لأعضاء
            جروبك.
          </p>
          <Button
            type="button"
            size="sm"
            className="mt-3 rounded-full"
            disabled={busy}
            onClick={() => onChange(false)}
          >
            {busy ? (
              <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <KeyRound className="me-1.5 h-3.5 w-3.5" />
            )}
            إنشاء كود الدخول
          </Button>
        </>
      )}

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>تغيّر كود الدخول؟</AlertDialogTitle>
            <AlertDialogDescription>
              الكود القديم هيتوقف فورًا ومحدش هيعرف يسجل بيه. الحسابات المسجلة بالفعل مش هتتأثر،
              وابعته للجروب من جديد بعد التغيير.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirming(false);
                onChange(true);
              }}
            >
              أيوه، غيّر الكود
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}