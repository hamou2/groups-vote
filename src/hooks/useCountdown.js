import { useEffect, useRef, useState } from 'react';
import { countdownParts } from '@/lib/format';

export default function useCountdown(targetIso, offsetMs = 0, onDone) {
  const [now, setNow] = useState(() => Date.now());
  const doneRef = useRef(false);
  const doneCallback = useRef(onDone);
  doneCallback.current = onDone;

  useEffect(() => {
    doneRef.current = false;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [targetIso]);

  const target = Date.parse(targetIso);
  const parts = Number.isFinite(target)
    ? countdownParts(target - (now + offsetMs))
    : null;
  const ended = parts ? parts.ended : false;

  useEffect(() => {
    if (ended && !doneRef.current) {
      doneRef.current = true;
      if (typeof doneCallback.current === 'function') doneCallback.current();
    }
  }, [ended]);

  return parts;
}