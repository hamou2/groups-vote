import React from 'react';
import { DragDropContext } from '@hello-pangea/dnd';
import { Info } from 'lucide-react';
import RosterCalendarDay from '@/components/roster/RosterCalendarDay';

export default function RosterCalendar({
  table,
  people,
  calendar,
  coverage,
  codes,
  settings,
  locked,
  approved,
  onMove,
}) {
  const nameOf = {};
  people.forEach((person) => {
    nameOf[person.id] = person.name;
  });
  const colorOf = {};
  codes.forEach((code) => {
    colorOf[code.key] = code.color;
  });

  const bucketsOf = (day) => {
    const buckets = {};
    codes.forEach((code) => {
      buckets[code.key] = [];
    });
    people.forEach((person) => {
      const code = (table[person.id] || {})[String(day)];
      if (code && buckets[code]) buckets[code].push(person.id);
    });
    return buckets;
  };

  const handleDragEnd = (result) => {
    if (!result.destination || approved) return;
    const [fromDay, fromCode] = result.source.droppableId.split(':');
    const [toDay, toCode] = result.destination.droppableId.split(':');
    const personId = result.draggableId.split(':')[0];
    if (fromDay === toDay && fromCode === toCode) return;
    onMove({ personId, fromDay: Number(fromDay), toDay: Number(toDay), code: toCode });
  };

  return (
    <div className="space-y-2">
      <p className="flex items-start gap-1.5 rounded-2xl bg-muted/60 px-3 py-2 text-[10px] font-semibold leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        اسحب الاسم وانقله ليوم أو شفت تاني — لو الشخص عنده شفت في اليوم الجديد بيحصل تبديل تلقائي بين
        اليومين، والتحقق والتغطية بيتحدّثوا لحظيًا. الخلايا المقفولة 🔒 مش بتتسحب، وبعد ما تخلص اضغط
        «حفظ».
      </p>
      <DragDropContext onDragEnd={handleDragEnd}>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {calendar.map((item) => (
            <RosterCalendarDay
              key={item.day}
              item={item}
              settings={settings}
              coverage={coverage || {}}
              codes={codes}
              buckets={bucketsOf(item.day)}
              nameOf={nameOf}
              colorOf={colorOf}
              locked={locked}
              approved={approved}
            />
          ))}
        </div>
      </DragDropContext>
    </div>
  );
}