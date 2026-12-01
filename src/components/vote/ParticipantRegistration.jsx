import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Loader2, ShieldCheck } from 'lucide-react';
import ProfileFields from '@/components/vote/ProfileFields';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { GROUPS } from '@/lib/groups';
import { useParticipant } from '@/lib/participantStore';

// A scanned group barcode opens /profile?join=3B-ABC-DEF, so the group and its
// code arrive already filled in.
function readJoinParam() {
  try {
    const raw = new URLSearchParams(window.location.search).get('join') || '';
    const value = raw.trim().toUpperCase();
    const group = GROUPS.find((option) => value.startsWith(option));
    return group ? { group, code: value } : { group: '', code: '' };
  } catch (error) {
    return { group: '', code: '' };
  }
}

export default function ParticipantRegistration({
  onComplete,
  completeLabel = 'الذهاب لملفي',
  onRegistered,
}) {
  const { setSession } = useParticipant();
  const [fullName, setFullName] = useState('');
  const [group, setGroup] = useState(readJoinParam().group);
  const [groupCode, setGroupCode] = useState(readJoinParam().code);
  const [gender, setGender] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState('');
  const [copied, setCopied] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (!group) {
      setError('اختر مجموعتك أولاً.');
      return;
    }
    setBusy(true);
    try {
      const data = await api.participant('register', {
        full_name: fullName,
        group,
        group_code: groupCode,
        gender,
        photo_url: photoUrl,
        password,
      });
      if (data && data.token) {
        setSession(data.token, data.participant);
        setRecoveryCode(data.recovery_code || '');
        if (onRegistered) onRegistered(data.participant);
      } else {
        setError((data && data.error) || 'تعذّر حفظ البيانات، جرّب تاني.');
      }
    } catch (err) {
      setError('تعذّر الاتصال بالسيرفر، حاول تاني.');
    } finally {
      setBusy(false);
    }
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(recoveryCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      /* clipboard unavailable */
    }
  };

  if (recoveryCode) {
    return (
      <div className="rounded-3xl border border-success/40 bg-card p-6 shadow-soft">
        <div className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-success/15 text-success">
          <Check className="h-6 w-6" />
        </div>
        <h2 className="font-heading text-lg font-extrabold text-primary">
          تم تسجيل بياناتك بنجاح.
        </h2>
        <p className="mt-1.5 text-sm text-muted-foreground">
          بياناتك محفوظة، وهتستخدم في كل التصويتات الجاية من غير ما تدخلها تاني.
        </p>

        <div className="mt-4 rounded-2xl border border-dashed border-accent/40 bg-accent/5 p-3">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-accent">
            <ShieldCheck className="h-3.5 w-3.5" />
            كود الاستعادة — احفظه في مكان آمن
          </p>
          <div className="mt-2 flex items-center gap-2">
            <code className="flex-1 rounded-xl bg-card px-3 py-2 font-mono text-sm font-bold tracking-widest text-primary">
              {recoveryCode}
            </code>
            <Button type="button" size="sm" variant="outline" onClick={copyCode} className="rounded-full">
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            </Button>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            لو دخلت من موبايل جديد، الكود ده هو اللي بيرجّعلك بياناتك وحجوزاتك.
          </p>
        </div>

        {onComplete ? (
          <Button className="mt-4 w-full rounded-full" onClick={onComplete}>
            {completeLabel}
          </Button>
        ) : (
          <Button asChild className="mt-4 w-full rounded-full">
            <Link to="/profile">{completeLabel}</Link>
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-6">
      <h2 className="font-heading text-lg font-extrabold text-primary">سجّل بياناتك</h2>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        تقدر تسجل بياناتك في أي وقت، حتى لو مفيش تصويت شغال. التسجيل مش بيحجزلك قسم — بياناتك بتتحفظ مرة واحدة
        وبتستخدم في كل التصويتات الجاية.
      </p>

      <form onSubmit={submit} className="mt-4 space-y-4">
        <ProfileFields
          fullName={fullName}
          setFullName={setFullName}
          group={group}
          setGroup={setGroup}
          groupCode={groupCode}
          setGroupCode={setGroupCode}
          gender={gender}
          setGender={setGender}
          photoUrl={photoUrl}
          setPhotoUrl={setPhotoUrl}
          password={password}
          setPassword={setPassword}
          onError={setError}
          disabled={busy}
        />

        {error ? (
          <p className="rounded-xl bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">
            {error}
          </p>
        ) : null}

        <Button type="submit" className="w-full rounded-full" disabled={busy}>
          {busy ? <Loader2 className="me-1.5 h-4 w-4 animate-spin" /> : null}
          حفظ البيانات
        </Button>
      </form>
    </div>
  );
}