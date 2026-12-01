import React from 'react';
import ParticipantAvatar from '@/components/ParticipantAvatar';
import { formatClock } from '@/lib/format';

export default function ParticipantRow({ reservation, timezone }) {
  return (
    <li className="flex items-center gap-2 rounded-xl px-1 py-1">
      <span className="w-5 shrink-0 text-center text-[11px] font-bold text-muted-foreground">
        {reservation.rank}.
      </span>
      <ParticipantAvatar
        size="xs"
        name={reservation.name}
        gender={reservation.gender}
        photoUrl={reservation.photo_url}
      />
      <span className="min-w-0 flex-1 truncate text-xs font-semibold text-foreground">
        {reservation.name}
      </span>
      {reservation.group ? (
        <span
          className="shrink-0 rounded-full bg-secondary px-1.5 py-0.5 font-mono text-[9px] font-bold text-secondary-foreground"
          dir="ltr"
        >
          {reservation.group}
        </span>
      ) : null}
      {reservation.changed_at ? (
        <span className="shrink-0 rounded-full bg-accent/15 px-1.5 py-0.5 text-[9px] font-bold text-accent">
          (تغيير)
        </span>
      ) : null}
      {reservation.is_admin ? (
        <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-0.5 text-[9px] font-bold text-primary">
          مسؤول
        </span>
      ) : null}
      <span className="shrink-0 font-mono text-[10px] text-muted-foreground" dir="ltr">
        {formatClock(reservation.reserved_at, timezone)}
      </span>
    </li>
  );
}