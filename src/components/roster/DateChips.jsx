import React from 'react';
import { X } from 'lucide-react';

export default function DateChips({ label, dates, onChange, hint }) {
  const list = Array.isArray(dates) ? dates : [];
  return (
    <div className="space-y-1">
      <span className="text-[10px] font-bold text-muted-foreground">{label}</span>
      <div className="flex flex-wrap items-center gap-1">
        {list.map((date) => (
          <button
            key={date}
            type="button"
            onClick={() => onChange(list.filter((item) => item !== date))}
            className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold text-secondary-foreground"
          >
            {date.slice(5)}
            <X className="h-2.5 w-2.5" />
          </button>
        ))}
        <input
          type="date"
          value=""
          aria-label={hint || label}
          onChange={(event) => {
            const value = event.target.value;
            if (value && !list.includes(value)) onChange([...list, value].sort());
          }}
          className="w-[7.5rem] rounded-md border border-input bg-background px-1.5 py-1 text-[10px]"
        />
      </div>
    </div>
  );
}