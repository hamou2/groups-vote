import React, { useRef, useState } from 'react';
import { Camera, Loader2, Lock, Trash2, UserRound } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import ParticipantAvatar from '@/components/ParticipantAvatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { GROUPS } from '@/lib/groups';
import useClosedGroups from '@/hooks/useClosedGroups';
import { cn } from '@/lib/utils';

const GENDERS = [
  { value: 'male', label: 'ذكر' },
  { value: 'female', label: 'أنثى' },
];

export default function ProfileFields({
  fullName,
  setFullName,
  group,
  setGroup,
  groupCode,
  setGroupCode,
  gender,
  setGender,
  photoUrl,
  setPhotoUrl,
  password,
  setPassword,
  onError,
  disabled,
}) {
  const fileRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const closedGroups = useClosedGroups();
  const [closedNote, setClosedNote] = useState('');

  const handleFile = async (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    if (onError) onError('');
    if (!file.type.startsWith('image/')) {
      if (onError) onError('الملف لازم يكون صورة (JPG أو PNG أو WEBP).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      if (onError) onError('حجم الصورة أكبر من 5 ميجا، اختار صورة أصغر.');
      return;
    }
    setUploading(true);
    try {
      const result = await base44.integrations.Core.UploadPublicFile({ file });
      if (result && result.file_url) setPhotoUrl(result.file_url);
      else if (onError) onError('تعذّر رفع الصورة، جرّب تاني.');
    } catch (error) {
      if (onError) onError('تعذّر رفع الصورة، جرّب تاني.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="full-name">الاسم بالكامل</Label>
        <Input
          id="full-name"
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          placeholder="اكتب اسمك زي ما تحب يظهر في كارت القسم"
          maxLength={80}
          disabled={disabled}
          required
        />
      </div>

      {setPassword ? (
        <div className="space-y-1.5">
          <Label htmlFor="full-name-password" className="text-xs font-bold text-primary">
            كلمة السر (اختياري)
          </Label>
          <Input
            id="full-name-password"
            type="password"
            value={password || ''}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="اكتب كلمة سر تعرفها"
            autoComplete="new-password"
            disabled={disabled}
          />
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            لو نسيت كود الاستعادة أو حسابك خرج لأي سبب، اكتب اسمك وكلمة السر دي وهترجع تفتح حسابك
            وحجوزاتك.
          </p>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label>المجموعة</Label>
        <div className="grid grid-cols-4 gap-2">
          {GROUPS.map((option) => {
            const selected = group === option;
            const closed = closedGroups.includes(option);
            return (
              <button
                key={option}
                type="button"
                disabled={disabled}
                onClick={() => {
                  if (closed) {
                    setClosedNote(option);
                    return;
                  }
                  setClosedNote('');
                  if (setGroupCode && option !== group) setGroupCode('');
                  setGroup(option);
                }}
                onMouseEnter={() => {
                  if (closed) setClosedNote(option);
                }}
                className={cn(
                  'inline-flex items-center justify-center gap-1 rounded-2xl border py-2 font-mono text-sm font-bold transition',
                  closed
                    ? 'cursor-not-allowed border-dashed border-border bg-muted text-muted-foreground/50'
                    : selected
                      ? 'border-accent bg-accent/10 text-accent'
                      : 'border-border bg-card text-muted-foreground hover:border-primary/30'
                )}
              >
                {closed ? <Lock className="h-3 w-3" /> : null}
                {option}
              </button>
            );
          })}
        </div>
        {closedNote ? (
          <p className="rounded-xl bg-muted px-2.5 py-1.5 text-[11px] font-bold text-primary">
            مجموعة {closedNote} مكتملة — التسجيل فيها مقفول.
          </p>
        ) : (
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            اختار مجموعتك عشان تظهر معاك في كل التصويتات.
          </p>
        )}
      </div>

      {setGroupCode && group ? (
        <div className="space-y-1.5">
          <Label htmlFor="group-code" className="text-xs font-bold text-primary">
            كود دخول الجروب
          </Label>
          <Input
            id="group-code"
            value={groupCode || ''}
            onChange={(event) => setGroupCode(event.target.value)}
            placeholder="3B-K7M-2QX"
            dir="ltr"
            autoComplete="off"
            className="text-center font-mono tracking-widest"
            disabled={disabled}
          />
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            الكود ده بياخده مسؤول جروبك من لوحة التحكم ويبعته لأعضاء الجروب. من غيره التسجيل في
            الجروب مش هيتم.
          </p>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label>النوع</Label>
        <div className="grid grid-cols-2 gap-2">
          {GENDERS.map((option) => {
            const selected = gender === option.value;
            return (
              <button
                key={option.value}
                type="button"
                disabled={disabled}
                onClick={() => setGender(option.value)}
                className={cn(
                  'flex items-center justify-center gap-2 rounded-2xl border px-3 py-2.5 text-sm font-bold transition',
                  selected
                    ? 'border-accent bg-accent/10 text-accent'
                    : 'border-border bg-card text-muted-foreground hover:border-primary/30'
                )}
              >
                <UserRound className="h-4 w-4" />
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="photo">الصورة الشخصية (اختياري)</Label>
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3">
          <ParticipantAvatar
            size="lg"
            name={fullName}
            gender={gender || 'male'}
            photoUrl={photoUrl}
          />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              لو مضفتش صورة، بنستخدم الأيقونة الافتراضية المناسبة لنوعك.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-full"
                disabled={uploading || disabled}
                onClick={() => fileRef.current && fileRef.current.click()}
              >
                {uploading ? (
                  <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="me-1.5 h-3.5 w-3.5" />
                )}
                {photoUrl ? 'تغيير الصورة' : 'إضافة صورة'}
              </Button>
              {photoUrl ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="rounded-full text-destructive"
                  disabled={disabled}
                  onClick={() => setPhotoUrl('')}
                >
                  <Trash2 className="me-1.5 h-3.5 w-3.5" />
                  إزالة
                </Button>
              ) : null}
            </div>
          </div>
        </div>
        <input
          ref={fileRef}
          id="photo"
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFile}
        />
      </div>
    </div>
  );
}