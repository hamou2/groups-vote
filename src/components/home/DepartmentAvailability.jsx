import React from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

export default function DepartmentAvailability({ departments, compact = false }) {
  const visible = departments.filter((department) => department.capacity !== null);
  if (!visible.length) return null;

  return (
    <div
      className={cn(
        'grid gap-2',
        compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'
      )}
    >
      {visible.map((department) => {
        const capacity = Number(department.capacity) || 0;
        const reserved = Number(department.reserved_count) || 0;
        const percent = capacity ? Math.min(100, Math.round((reserved / capacity) * 100)) : 0;
        return (
          <div
            key={department.id}
            className={cn(
              'rounded-2xl border px-3 py-2',
              department.is_full ? 'border-border bg-muted/60' : 'border-border bg-card'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-xs font-bold text-foreground">
                {department.icon ? <span className="me-1">{department.icon}</span> : null}
                {department.name}
              </p>
              <span
                className={cn(
                  'shrink-0 text-[11px] font-bold',
                  department.is_full ? 'text-muted-foreground' : 'text-accent'
                )}
              >
                {department.is_full ? 'اكتمل' : `${department.remaining} متبقي`}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={cn('h-full rounded-full', department.is_full ? 'bg-muted-foreground/50' : 'bg-accent')}
                style={{ width: `${percent}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}