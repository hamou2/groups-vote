import React, { useEffect, useRef, useState } from 'react';
import { Image } from '@/components/ui/image';

// شعار تمريض سوهاج كخلفية حيّة في الهيرو: بتطفو دايمًا، وبتتحرك وتتمايل مع المؤشر أو اللمس.
export default function HeroEmblem() {
  const hostRef = useRef(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  useEffect(() => {
    const host = hostRef.current && hostRef.current.parentElement;
    if (!host) return undefined;

    const move = (event) => {
      const rect = host.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      setPos({
        x: (event.clientX - rect.left) / rect.width - 0.5,
        y: (event.clientY - rect.top) / rect.height - 0.5,
      });
      setActive(true);
    };
    const leave = () => {
      setPos({ x: 0, y: 0 });
      setActive(false);
    };

    host.addEventListener('pointermove', move);
    host.addEventListener('pointerdown', move);
    host.addEventListener('pointerleave', leave);
    host.addEventListener('pointercancel', leave);
    return () => {
      host.removeEventListener('pointermove', move);
      host.removeEventListener('pointerdown', move);
      host.removeEventListener('pointerleave', leave);
      host.removeEventListener('pointercancel', leave);
    };
  }, []);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 -end-16 z-0 flex items-center justify-end sm:-end-8 lg:end-2"
    >
      <div className="relative animate-emblem-float">
        <div
          className="absolute inset-6 rounded-full bg-accent/25 blur-3xl transition-opacity duration-500"
          style={{ opacity: active ? 0.9 : 0.5 }}
        />
        <div
          className="relative will-change-transform"
          style={{
            transform: `translate3d(${pos.x * 26}px, ${pos.y * 20}px, 0) rotate(${pos.x * 8}deg) scale(${
              active ? 1.06 : 1
            })`,
            transition: 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <Image
            src="/emblem.png"
            alt=""
            fittingType="fit"
            className="h-56 w-56 opacity-40 drop-shadow-[0_0_45px_rgba(255,255,255,0.18)] sm:h-80 sm:w-80 sm:opacity-60 lg:h-[26rem] lg:w-[26rem] lg:opacity-85"
          />
        </div>
      </div>
    </div>
  );
}