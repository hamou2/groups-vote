import React from 'react';
import { Building2, Lock, Shuffle } from 'lucide-react';

export default function DepartmentsPreview({ departments, capacitiesVisible }) {
  if (!departments.length) return null;

  return (
    <div className="mt-4 rounded-3xl border border-border bg-card p-4 shadow-soft sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 font-heading text-base font-extrabold text-primary sm:text-lg">
          الأقسام المشاركة
          <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-bold text-secondary-foreground">
            {departments.length}
          </span>
        </h2>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-warning/15 px-3 py-1 text-[11px] font-bold text-warning">
          <Shuffle className="h-3.5 w-3.5" />
          بدون ترتيب
        </span>
      </div>
      <p className="mt-1.5 text-[11px] font-semibold leading-relaxed text-muted-foreground">
        الأقسام معروضة من غير ترتيب، وترتيب الأماكن والحجز بيفتحوا مع بداية التصويت.
      </p>

      <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {departments.map((department) => {
          const capacity = Number(department.capacity) || 0;
          return (
            <div
              key={department.id}
              className="rounded-2xl border border-border bg-secondary/40 p-3.5"
            >
              <div className="flex items-start gap-2.5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-card text-lg shadow-card">
                  {department.icon || <Building2 className="h-5 w-5 text-accent" />}
                </span>
                <div className="min-w-0">
                  <p className="truncate font-heading text-sm font-extrabold text-primary">
                    {department.name}
                  </p>
                  {department.description ? (
                    <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                      {department.description}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/70 pt-2.5">
                <span className="text-[11px] font-bold text-muted-foreground">
                  {capacitiesVisible && capacity ? `السعة: ${capacity}` : 'السعة تظهر في الموعد'}
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-card px-2 py-0.5 text-[10px] font-bold text-primary">
                  <Lock className="h-3 w-3" />
                  مقفول
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}