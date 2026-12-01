import React from 'react';
import { Image } from '@/components/ui/image';
import { cn } from '@/lib/utils';

const SIZE_CLASS = {
  xs: 'h-7 w-7',
  sm: 'h-8 w-8',
  md: 'h-11 w-11',
  lg: 'h-16 w-16',
  xl: 'h-24 w-24',
};

function MaleGlyph() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className="h-[62%] w-[62%]">
      <circle cx="32" cy="21" r="11.5" fill="white" />
      <path
        d="M9 57c0-12.2 10.3-20.5 23-20.5S55 44.8 55 57c0 1.7-1.3 3-3 3H12c-1.7 0-3-1.3-3-3z"
        fill="white"
      />
    </svg>
  );
}

function FemaleGlyph() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className="h-[64%] w-[64%]">
      <path
        d="M32 4.5c8 0 13.9 5.6 13.9 13.8 0 2.4-.4 4.4-1.1 6.1-1.2-4.3-3.4-6.8-6-8-4.4 2.6-12.6 2.8-17.2.9-1.6 1.7-2.6 4.1-2.9 7.1-1-1.7-1.6-3.8-1.6-6.1C17.1 9.9 23.9 4.5 32 4.5z"
        fill="white"
      />
      <circle cx="32" cy="25" r="11" fill="white" />
      <path
        d="M8 57c0-12 10.7-19.5 24-19.5S56 45 56 57c0 1.7-1.3 3-3 3H11c-1.7 0-3-1.3-3-3z"
        fill="white"
      />
    </svg>
  );
}

export default function ParticipantAvatar({
  name = '',
  gender = 'male',
  photoUrl = '',
  size = 'md',
  className = '',
}) {
  const isFemale = gender === 'female';
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full ring-2 ring-card',
        SIZE_CLASS[size] || SIZE_CLASS.md,
        isFemale ? 'bg-avatar-female' : 'bg-avatar-male',
        className
      )}
      title={name}
    >
      {photoUrl ? (
        <Image
          src={photoUrl}
          alt={name || 'صورة المشارك'}
          fittingType="fill"
          className="h-full w-full rounded-full object-cover"
        />
      ) : isFemale ? (
        <FemaleGlyph />
      ) : (
        <MaleGlyph />
      )}
    </span>
  );
}