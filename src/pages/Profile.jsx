import React, { useEffect, useState } from 'react';
import { HelpCircle, KeyRound, Loader2, Lock, LogOut, Save, Trash2 } from 'lucide-react';
import ParticipantRegistration from '@/components/vote/ParticipantRegistration';
import ProfileFields from '@/components/vote/ProfileFields';
import DeleteAccountCard from '@/components/profile/DeleteAccountCard';
import ParticipantAvatar from '@/components/ParticipantAvatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { groupLabel } from '@/lib/groups';
import { useParticipant } from '@/lib/participantStore';

export default function Profile() {
  const { participant, loading, token, updateParticipant, signOut, setSession } = useParticipant();
  const [fullName, setFullName] = useState(participant ? participant.full_name : '');
  const [group, setGroup] = useState(participant ? participant.group || '' : '');
  const [gender, setGender] = useState(participant ? participant.gender : '');
  const [photoUrl, setPhotoUrl] = useState(participant ? participant.photo_url || '' : '');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [codeBusy, setCodeBusy] = useState(false);
  const [recoverInput, setRecoverInput] = useState('');
  const [recoverError, setRecoverError] = useState('');
  const [loginName, setLoginName] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [registeredNow, setRegisteredNow] = useState(false);
  const [deleted, setDeleted] = useState(false);

  // Fill the form once the saved profile arrives (direct visits start empty).
  useEffect(() => {
    if (!participant) return;
    setFullName(participant.full_name || '');
    setGroup(participant.group || '');
    setGender(participant.gender || '');
    setPhotoUrl(participant.photo_url || '');
  }, [participant?.id]);

  const save = async (event) => {
    event.preventDefault();
    setError('');
    setSaved(false);
    setBusy(true);
    try {
      const data = await api.participant('updateProfile', {
        token: token(),
        full_name: fullName,
        group,
        gender,
        photo_url: photoUrl,
      });
      if (data && data.participant) {
        updateParticipant(data.participant);
        setSaved(true);
      } else {
        setError((data && data.error) || 'تعذّر حفظ البيانات، جرّب تاني.');
      }
    } catch (err) {
      setError('تعذّر الاتصال بالسيرفر، حاول تاني.');
    } finally {
      setBusy(false);
    }
  };

  const rotateCode = async () => {
    setCodeBusy(true);
    try {
      const data = await api.participant('rotateRecovery', { token: token() });
      if (data && data.recovery_code && participant) {
        updateParticipant({ ...participant, recovery_code: data.recovery_code });
      }
    } finally {
      setCodeBusy(false);
    }
  };

  const recover = async (event) => {
    event.preventDefault();
    setRecoverError('');
    try {
      const data = await api.participant('recover', { recovery_code: recoverInput });
      if (data && data.token) {
        setSession(data.token, data.participant);
        setFullName(data.participant.full_name);
        setGender(data.participant.gender);
        setGroup(data.participant.group || '');
        setPhotoUrl(data.participant.photo_url || '');
      } else {
        setRecoverError((data && data.error) || 'كود الاستعادة غير صحيح.');
      }
    } catch (err) {
      setRecoverError('تعذّر الاتصال بالسيرفر، حاول تاني.');
    }
  };

  const loginWithPassword = async (event) => {
    event.preventDefault();
    setLoginError('');
    setLoginBusy(true);
    try {
      const data = await api.participant('loginWithPassword', {
        full_name: loginName,
        password: loginPassword,
      });
      if (data && data.token) {
        setSession(data.token, data.participant);
        setFullName(data.participant.full_name);
        setGender(data.participant.gender);
        setGroup(data.participant.group || '');
        setPhotoUrl(data.participant.photo_url || '');
        setLoginPassword('');
      } else {
        setLoginError((data && data.error) || 'الاسم أو كلمة السر غير صحيحة.');
      }
    } catch (err) {
      setLoginError('تعذّر الاتصال بالسيرفر، حاول تاني.');
    } finally {
      setLoginBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto flex max-w-md items-center justify-center gap-2 px-4 py-20 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
        <span className="text-xs font-semibold">بنحمّل بياناتك…</span>
      </div>
    );
  }

  if (deleted) {
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        <div className="rounded-3xl border border-border bg-card p-6 text-center shadow-soft">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-success/10 text-success">
            <Trash2 className="h-6 w-6" />
          </div>
          <h1 className="mt-3 font-heading text-lg font-extrabold text-primary">تم حذف حسابك</h1>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
            بياناتك وكل حجوزاتك اتمسحت، ومش هتظهر في قايمة المشاركين عند المسؤول.
          </p>
          <Button
            type="button"
            className="mt-4 w-full rounded-full"
            onClick={() => setDeleted(false)}
          >
            تسجيل حساب جديد
          </Button>
        </div>
      </div>
    );
  }

  if (!participant || registeredNow) {
    return (
      <div className="mx-auto max-w-xl px-4 py-8">
        <ParticipantRegistration
          onRegistered={() => setRegisteredNow(true)}
          onComplete={() => setRegisteredNow(false)}
          completeLabel="افتح ملفي"
        />

        {!participant ? (
          <div className="mt-4 rounded-3xl border border-border bg-card p-5 shadow-soft">
            <p className="flex items-center gap-1.5 text-xs font-bold text-primary">
              <KeyRound className="h-3.5 w-3.5" />
              عندك كود استعادة؟
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              لو سجلت بياناتك قبل كده على جهاز تاني، استخدم كود الاستعادة بدل ما تعمل تسجيل جديد.
            </p>
            <form onSubmit={recover} className="mt-2 space-y-2">
              <Input
                value={recoverInput}
                onChange={(event) => setRecoverInput(event.target.value)}
                placeholder="3B-XXXX-XXXX"
                dir="ltr"
                className="font-mono"
              />
              {recoverError ? (
                <p className="text-[11px] font-semibold text-destructive">{recoverError}</p>
              ) : null}
              <Button type="submit" variant="outline" className="w-full rounded-full">
                استعادة بياناتي
              </Button>
            </form>

            <div className="mt-4 border-t border-border pt-4">
              <p className="flex items-center gap-1.5 text-xs font-bold text-primary">
                <Lock className="h-3.5 w-3.5" />
                أو ادخل بكلمة السر
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                لو نسيت كود الاستعادة، اكتب اسمك بالكامل وكلمة السر اللي سجلت بيها.
              </p>
              <form onSubmit={loginWithPassword} className="mt-2 space-y-2">
                <Input
                  value={loginName}
                  onChange={(event) => setLoginName(event.target.value)}
                  placeholder="اسمك بالكامل"
                  disabled={loginBusy}
                />
                <Input
                  type="password"
                  value={loginPassword}
                  onChange={(event) => setLoginPassword(event.target.value)}
                  placeholder="كلمة السر"
                  autoComplete="current-password"
                  disabled={loginBusy}
                />
                {loginError ? (
                  <p className="text-[11px] font-semibold text-destructive">{loginError}</p>
                ) : null}
                <Button
                  type="submit"
                  variant="outline"
                  className="w-full rounded-full"
                  disabled={loginBusy}
                >
                  {loginBusy ? <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                  دخول بكلمة السر
                </Button>
              </form>
            </div>

            <div className="mt-4 rounded-2xl border border-dashed border-warning/40 bg-warning/5 p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-bold text-warning">
                <HelpCircle className="h-3.5 w-3.5" />
                نسيت كلمة السر؟
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                كلّم الليدر يمسح حسابك، وبعدها اعمل حساب جديد بنفس الاسم اللي سجلت بيه قبل كده.
              </p>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <div className="rounded-3xl border border-border bg-card p-5 shadow-soft">
        <div className="flex items-center gap-3">
          <ParticipantAvatar
            size="lg"
            name={participant.full_name}
            gender={participant.gender}
            photoUrl={participant.photo_url}
          />
          <div className="min-w-0">
            <h1 className="truncate font-heading text-lg font-extrabold text-primary">
              {participant.full_name}
            </h1>
            <p className="text-[11px] font-bold text-primary">{groupLabel(participant.group)}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] font-bold text-accent">
              الكود الشخصي:
              <code className="font-mono tracking-widest text-primary" dir="ltr">
                {participant.personal_code || '—'}
              </code>
            </p>
            <p className="text-[11px] text-muted-foreground">
              مسجّل من {formatDate(participant.created_date)}
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="ms-auto rounded-full text-muted-foreground"
            onClick={signOut}
          >
            <LogOut className="me-1.5 h-3.5 w-3.5" />
            خروج
          </Button>
        </div>

        <form onSubmit={save} className="mt-5 space-y-4 border-t border-border pt-5">
          <ProfileFields
            fullName={fullName}
            setFullName={setFullName}
            group={group}
            setGroup={setGroup}
            gender={gender}
            setGender={setGender}
            photoUrl={photoUrl}
            setPhotoUrl={setPhotoUrl}
            onError={setError}
            disabled={busy}
          />

          {error ? (
            <p className="rounded-xl bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">
              {error}
            </p>
          ) : null}
          {saved ? (
            <p className="rounded-xl bg-success/10 px-3 py-2 text-xs font-semibold text-success">
              تم حفظ بياناتك بنجاح.
            </p>
          ) : null}

          <Button type="submit" className="w-full rounded-full" disabled={busy}>
            {busy ? <Loader2 className="me-1.5 h-4 w-4 animate-spin" /> : <Save className="me-1.5 h-4 w-4" />}
            حفظ البيانات
          </Button>
          <p className="text-center text-[11px] text-muted-foreground">
            تعديل بياناتك مش بيغيّر ترتيب أو وقت أي حجز قديم.
          </p>
        </form>

        <div className="mt-5 rounded-2xl border border-dashed border-accent/40 bg-accent/5 p-3">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-accent">
            <KeyRound className="h-3.5 w-3.5" />
            كود الاستعادة للدخول من جهاز جديد
          </p>
          {participant.recovery_code ? (
            <code
              className="mt-2 block rounded-xl bg-card px-3 py-2 font-mono text-sm font-bold tracking-widest text-primary"
              dir="ltr"
            >
              {participant.recovery_code}
            </code>
          ) : null}
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
            كود الاستعادة بيخصك لوحدك ومش بيظهر لحد غيرك. لو محتاج كود جديد (الكود القديم هيتلغي)،
            اضغط توليد كود.
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="mt-2 rounded-full"
            onClick={rotateCode}
            disabled={codeBusy}
          >
            {codeBusy ? <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> : null}
            توليد كود استعادة جديد
          </Button>
        </div>

        <DeleteAccountCard
          token={token}
          onDeleted={() => {
            signOut();
            setDeleted(true);
          }}
        />
      </div>
    </div>
  );
}