import React, { useState } from 'react';
import { FileDown, FileSpreadsheet, FileText, ImageDown, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { exportCsv, exportExcel, printRoster, printRosterPlain } from '@/lib/rosterExport';

export default function RosterExport({ payload, onLog, onPrintImage }) {
  const [busy, setBusy] = useState(false);
  const run = (format, action) => {
    action(payload);
    if (onLog) onLog(format);
  };
  // صورة الجدول زي ما هو ظاهر في الشاشة (ألوان وبادجات وأعمدة).
  const image = async (plain) => {
    if (!onPrintImage || busy) return;
    setBusy(true);
    try {
      await onPrintImage(plain);
      if (onLog) onLog(plain ? 'image-plain' : 'image');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap gap-1.5">
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="rounded-full text-[11px]"
        onClick={() => run('csv', exportCsv)}
      >
        <FileText className="me-1.5 h-3.5 w-3.5" />
        CSV
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="rounded-full text-[11px]"
        onClick={() => run('excel', exportExcel)}
      >
        <FileSpreadsheet className="me-1.5 h-3.5 w-3.5" />
        Excel
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="rounded-full text-[11px]"
        onClick={() => run('pdf', printRoster)}
      >
        <Printer className="me-1.5 h-3.5 w-3.5" />
        PDF / طباعة
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="rounded-full text-[11px]"
        onClick={() => run('pdf-plain', printRosterPlain)}
        title="نسخة PDF بدون الرضا الحقيقي وبدون الملاحظات"
      >
        <FileDown className="me-1.5 h-3.5 w-3.5" />
        PDF بدون رضا وملاحظات
      </Button>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        className="rounded-full text-[11px]"
        disabled={busy}
        onClick={() => image(false)}
        title="طباعة الجدول كصورة بنفس شكل الشاشة — بالملاحظات والرضا الحقيقي"
      >
        <ImageDown className="me-1.5 h-3.5 w-3.5" />
        صورة زي الشاشة
      </Button>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        className="rounded-full text-[11px]"
        disabled={busy}
        onClick={() => image(true)}
        title="صورة الجدول بدون الملاحظات وبدون الرضا الحقيقي"
      >
        <ImageDown className="me-1.5 h-3.5 w-3.5" />
        صورة بدون رضا وملاحظات
      </Button>
    </div>
  );
}