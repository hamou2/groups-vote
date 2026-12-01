import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Info,
  Lock,
  PencilLine,
  Radio,
  Users,
  WifiOff,
} from 'lucide-react';
import Countdown from '@/components/Countdown';
import DepartmentCard from '@/components/vote/DepartmentCard';
import DepartmentsPreview from '@/components/vote/DepartmentsPreview';
import ParticipantAvatar from '@/components/ParticipantAvatar';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { departmentsForDisplay } from '@/lib/departmentOrder';
import { monthYearLabel, formatDateTime } from '@/lib/format';
import { statusLabel } from '@/lib/pollStatus';
import { useParticipant } from '@/lib/participantStore';
import { cn } from '@/lib/utils';

const NOTICE_STYLES = {
  success: 'bg-success/10 text-success',
  warn: 'bg-warning/15 text-warning',
  error: 'bg-destructive/10 text-destructive',
  info: 'bg-secondary text-secondary-foreground',
};

export default function VotingPanel({ poll, serverTime, participant, onRefresh, offline }) {
  const { token } = useParticipant();
  const [notice, setNotice] = useState(null);
  const [busyId, setBusyId] = useState('');
  const offsetMs = serverTime ? Date.parse(serverTime) - Date.now() : 0;

  const myDepartment = poll.departments.find((department) =>
    (department.reservations || []).some((reservation) => reservation.is_mine)
  );
  const myDepartmentName = myDepartment ? myDepartment.name : '';
  const displayDepartments = departmentsForDisplay(poll.departments, poll);

  const handleReserve = async (department) => {
    setBusyId(department.id);
    setNotice(null);
    try {
      const data = await api.reserve({
        token: token(),
        poll_id: poll.id,
        department_id: department.id,
      });
      if (data && data.ok) {
        setNotice({
          type: 'success',
          text:
            data.completed && data.status === 'completed'
              ? 'تم حجز قسمك بنجاح! تم الانتهاء من التصويت.'
              : `تم حجز قسمك بنجاح! (${data.department_name})`,
        });
      } else if (data && data.code === 'changed') {
        setNotice({
          type: 'success',
          text: `تم تغيير قسمك إلى ${data.department_name}.`,
        });
      } else if (data && data.code === 'already_reserved') {
        setNotice({ type: 'warn', text: `أنت حجزت بالفعل قسم ${data.department_name}.` });
      } else if (data && data.code === 'full') {
        setNotice({ type: 'warn', text: 'القسم اتملى، شوف غيره.' });
      } else if (data && data.code === 'not_started') {
        setNotice({ type: 'warn', text: 'التصويت لم يبدأ بعد.' });
      } else if (data && (data.code === 'closed' || data.code === 'completed')) {
        setNotice({ type: 'warn', text: 'انتهى وقت التصويت.' });
      } else if (data && data.code === 'too_fast') {
        setNotice({ type: 'info', text: data.message || 'استنى لحظة وجرّب تاني.' });
      } else {
        setNotice({
          type: 'error',
          text: (data && (data.message || data.error)) || 'تعذّر إتمام الحجز، جرّب تاني.',
        });
      }
      await onRefresh();
    } catch (error) {
      setNotice({ type: 'error', text: 'الاتصال ضعيف، بنحاول نحدّث البيانات.' });
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-5">
      {offline ? (
        <div className="mb-3 flex items-center gap-2 rounded-2xl bg-warning/15 px-3 py-2 text-xs font-bold text-warning">
          <WifiOff className="h-4 w-4" />
          الاتصال ضعيف، بنحاول نحدّث البيانات.
        </div>
      ) : null}

      <div className="rounded-3xl border border-border bg-card p-4 shadow-soft sm:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <ParticipantAvatar
            size="lg"
            name={participant.full_name}
            gender={participant.gender}
            photoUrl={participant.photo_url}
          />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold text-muted-foreground">مسجّل باسم</p>
            <p className="truncate font-heading text-base font-extrabold text-primary">
              {participant.full_name}
            </p>
            {myDepartmentName ? (
              <p className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-bold text-accent">
                <CheckCircle2 className="h-3 w-3" />
                قسمك: {myDepartmentName}
              </p>
            ) : null}
            {myDepartmentName && poll.status === 'active' ? (
              <p className="mt-1 text-[10px] text-muted-foreground">
                تقدر تغيّر قسمك من الكروت تحت قبل إغلاق التصويت.
              </p>
            ) : null}
          </div>
          <Button asChild size="sm" variant="outline" className="rounded-full">
            <Link to="/profile">
              <PencilLine className="me-1.5 h-3.5 w-3.5" />
              تعديل بياناتي
            </Link>
          </Button>
        </div>

        <div className="mt-4 border-t border-border pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="font-heading text-lg font-extrabold text-primary sm:text-2xl">
              {poll.title}
            </h1>
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold',
                poll.status === 'scheduled'
                  ? 'bg-warning/15 text-warning'
                  : 'bg-secondary text-secondary-foreground'
              )}
            >
              {poll.status === 'scheduled' ? <Lock className="h-3 w-3" /> : null}
              {poll.status === 'scheduled' ? 'التصويت مقفول' : statusLabel(poll.status)}
            </span>
          </div>
          <p className="mt-1 text-xs font-semibold text-muted-foreground">
            {monthYearLabel(poll.month, poll.year)} · {poll.timezone}
          </p>

          <div className="mt-3 grid gap-2 rounded-2xl bg-secondary/70 p-3 text-[11px] font-semibold text-secondary-foreground sm:grid-cols-2">
            <p className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-accent" />
              الفتح: {formatDateTime(poll.start_at, poll.timezone)}
            </p>
            <p className="flex items-center gap-2">
              <Clock3 className="h-4 w-4 text-primary" />
              الإغلاق: {formatDateTime(poll.end_at, poll.timezone)}
            </p>
          </div>

          {poll.status === 'active' ? (
            <div className="mt-3">
              <Countdown
                targetIso={poll.end_at}
                offsetMs={offsetMs}
                onDone={onRefresh}
                label="متبقي على إغلاق التصويت"
              />
            </div>
          ) : null}

          {poll.status === 'scheduled' ? (
            <div className="mt-3">
              <Countdown
                targetIso={poll.start_at}
                offsetMs={offsetMs}
                onDone={onRefresh}
                label="متبقي على بداية التصويت"
              />
              <p className="mt-2 text-[11px] font-semibold text-muted-foreground">
                التصويت مقفول دلوقتي، وهيفتح أوتوماتيك في الموعد من غير تحديث للصفحة.
              </p>
            </div>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-bold text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-accent" />
              {poll.remaining} مقعد متبقي من {poll.total_capacity}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Radio className="h-3.5 w-3.5 text-accent" />
              تحديث لحظي
            </span>
          </div>

          <p className="mt-3 flex items-start gap-2 rounded-2xl bg-primary/5 px-3 py-2 text-[11px] leading-relaxed text-primary">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              {poll.instructions || 'الأسبقية للي يحجز الأول، والأماكن محدودة.'}
            </span>
          </p>

          {notice ? (
            <p
              className={cn(
                'mt-3 flex items-start gap-2 rounded-2xl px-3 py-2 text-xs font-bold',
                NOTICE_STYLES[notice.type] || NOTICE_STYLES.info
              )}
            >
              {notice.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>{notice.text}</span>
            </p>
          ) : null}
        </div>
      </div>

      {poll.status === 'scheduled' ? (
        <DepartmentsPreview
          departments={displayDepartments}
          capacitiesVisible={poll.capacities_visible}
        />
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {displayDepartments.map((department) => (
            <DepartmentCard
              key={department.id}
              department={{ ...department, detailsHidden: poll.details_hidden }}
              pollStatus={poll.status}
              myDepartmentName={myDepartmentName}
              isMine={myDepartment ? myDepartment.id === department.id : false}
              onReserve={handleReserve}
              reserving={busyId === department.id}
              timezone={poll.timezone}
            />
          ))}
        </div>
      )}
    </div>
  );
}