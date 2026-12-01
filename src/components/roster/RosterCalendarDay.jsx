import React from 'react';
import { Draggable, Droppable } from '@hello-pangea/dnd';
import { Lock } from 'lucide-react';
import { WEEKDAY_NAMES, dayPlan } from '@/lib/roster';
import { cn } from '@/lib/utils';

export default function RosterCalendarDay({
  item,
  settings,
  coverage,
  codes,
  buckets,
  nameOf,
  colorOf,
  locked,
  approved,
}) {
  const plan = dayPlan(item.date, item.weekday, settings);
  const need = coverage[String(item.day)] || {};
  const mismatch = codes.some(
    (code) => (buckets[code.key] || []).length !== (Number(need[code.key]) || 0)
  );

  return (
    <div
      className={cn(
        'rounded-2xl border border-border bg-card p-1.5 shadow-card',
        plan.kind === 'holiday' ? 'bg-destructive/5' : '',
        plan.kind === 'weekend' ? 'bg-muted/50' : ''
      )}
    >
      <div className="flex items-center justify-between gap-1 px-0.5">
        <p className="font-heading text-[11px] font-extrabold text-primary">
          {item.day}
          <span className="ms-1 text-[9px] font-bold text-muted-foreground">
            {WEEKDAY_NAMES[item.weekday].replace('ال', '')}
          </span>
        </p>
        <span
          className={cn(
            'rounded-full px-1.5 py-0.5 text-[8px] font-extrabold',
            mismatch ? 'bg-destructive/15 text-destructive' : 'bg-success/10 text-success'
          )}
        >
          {codes
            .map(
              (code) =>
                `${code.key} ${(buckets[code.key] || []).length}/${Number(need[code.key]) || 0}`
            )
            .join(' · ')}
        </span>
      </div>

      <div className="mt-1 space-y-1">
        {codes.map((code) => (
          <Droppable droppableId={`${item.day}:${code.key}`} key={code.key}>
            {(provided, snapshot) => (
              <div
                ref={provided.innerRef}
                {...provided.droppableProps}
                className={cn(
                  'min-h-[26px] rounded-xl border border-dashed p-1 transition',
                  snapshot.isDraggingOver
                    ? 'border-primary bg-primary/10'
                    : 'border-border/70 bg-background/40'
                )}
              >
                <p
                  className="mb-1 text-[8px] font-extrabold opacity-80"
                  style={{ color: code.color }}
                >
                  {code.name}
                </p>
                <div className="flex flex-wrap gap-1">
                  {(buckets[code.key] || []).map((personId, index) => {
                    const isLocked = locked.includes(`${personId}:${item.day}`);
                    return (
                      <Draggable
                        key={personId}
                        draggableId={`${personId}:${item.day}`}
                        index={index}
                        isDragDisabled={approved || isLocked}
                      >
                        {(drag, dragSnapshot) => (
                          <div
                            ref={drag.innerRef}
                            {...drag.draggableProps}
                            {...drag.dragHandleProps}
                            title={`${nameOf[personId] || ''} — يوم ${item.day}`}
                            style={{
                              ...drag.draggableProps.style,
                              backgroundColor: colorOf[code.key],
                            }}
                            className={cn(
                              'flex max-w-full items-center gap-0.5 rounded-lg px-1.5 py-0.5 text-[9px] font-bold text-white',
                              dragSnapshot.isDragging ? 'shadow-lg ring-2 ring-primary' : 'shadow-sm',
                              approved || isLocked ? 'cursor-default opacity-90' : 'cursor-grab'
                            )}
                          >
                            <span className="truncate">{nameOf[personId] || '—'}</span>
                            {isLocked ? <Lock className="h-2.5 w-2.5 shrink-0" /> : null}
                          </div>
                        )}
                      </Draggable>
                    );
                  })}
                  {provided.placeholder}
                </div>
              </div>
            )}
          </Droppable>
        ))}
      </div>
    </div>
  );
}