import React from 'react';
import useCountdown from '@/hooks/useCountdown';

function Unit({ value, label }) {
  return (
    <div className="flex min-w-[3.1rem] flex-col items-center rounded-xl bg-secondary px-2 py-1.5">
      <span className="font-mono text-lg font-bold leading-none text-primary">
        {String(value).padStart(2, '0')}
      </span>
      <span className="mt-0.5 text-[10px] text-muted-foreground">{label}</span>
    </div>
  );
}

export default function Countdown({ targetIso, offsetMs = 0, onDone, label }) {
  const parts = useCountdown(targetIso, offsetMs, onDone);
  if (!parts) return null;
  return (
    <div className="space-y-1.5">
      {label ? <p className="text-xs font-semibold text-muted-foreground">{label}</p> : null}
      <div className="flex items-center gap-2" dir="ltr">
        <Unit value={parts.days} label="يوم" />
        <Unit value={parts.hours} label="ساعة" />
        <Unit value={parts.minutes} label="دقيقة" />
        <Unit value={parts.seconds} label="ثانية" />
      </div>
    </div>
  );
}