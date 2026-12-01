// تصدير جدول النوبتجيات: CSV وExcel وPDF (طباعة A4 أفقي عربي RTL).
import { wishStats } from '@/lib/roster';

const MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// plain: نسخة الطباعة المبسّطة — بدون عمود الملاحظات وبدون عمود الرضا الحقيقي.
export function rosterRows({ people, calendar, table, codes, coverage, satisfaction, plain = false }) {
  const rows = [];
  rows.push([
    'الاسم',
    ...(plain ? [] : ['ملاحظات']),
    ...calendar.map((item) => String(item.day)),
    ...codes.map((code) => code.key),
    'الإجمالي',
    ...(plain ? [] : ['الرضا الحقيقي']),
  ]);
  people.forEach((person) => {
    const row = table[person.id] || {};
    const counts = {};
    codes.forEach((code) => {
      counts[code.key] = 0;
    });
    calendar.forEach((item) => {
      const code = row[String(item.day)];
      if (code && counts[code] !== undefined) counts[code] += 1;
    });
    const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
    const stats = plain ? null : wishStats(person, row, calendar);
    rows.push([
      person.name,
      ...(plain ? [] : [person.note || '']),
      ...calendar.map((item) => row[String(item.day)] || ''),
      ...codes.map((code) => String(counts[code.key])),
      String(total),
      ...(plain ? [] : [stats.total ? `${stats.percent}% (${stats.met}/${stats.total})` : '—']),
    ]);
  });
  codes.forEach((code) => {
    rows.push([
      `إجمالي ${code.key}`,
      '',
      ...calendar.map((item) => {
        const need = Number(((coverage || {})[String(item.day)] || {})[code.key]) || 0;
        const have = people.reduce(
          (sum, person) => sum + ((table[person.id] || {})[String(item.day)] === code.key ? 1 : 0),
          0
        );
        return `${have}/${need}`;
      }),
      ...codes.map(() => ''),
      '',
      ...(plain ? [] : ['']),
    ]);
  });
  return rows;
}

export function exportCsv({ schedule, ...rest }) {
  const rows = rosterRows(rest);
  const csv = rows
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\r\n');
  download(
    new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }),
    `نوبتجيات-${schedule.month}-${schedule.year}.csv`
  );
}

export function exportExcel({ schedule, ...rest }) {
  const rows = rosterRows(rest);
  const body = rows
    .map(
      (row, index) =>
        `<tr>${row
          .map(
            (cell) =>
              `<td style="border:1px solid #999;padding:3px;text-align:center;${
                index === 0 ? 'background:#dbeafe;font-weight:bold;' : ''
              }">${String(cell)}</td>`
          )
          .join('')}</tr>`
    )
    .join('');
  const html = `<html dir="rtl"><head><meta charset="utf-8" /></head><body><table dir="rtl" style="border-collapse:collapse;font-family:Arial">${body}</table></body></html>`;
  download(
    new Blob([`\uFEFF${html}`], { type: 'application/vnd.ms-excel;charset=utf-8' }),
    `نوبتجيات-${schedule.month}-${schedule.year}.xls`
  );
}

export function printRoster(payload) {
  printTable({ ...payload, plain: false });
}

// نسخة PDF مبسّطة: بدون عمود الملاحظات وبدون الرضا الحقيقي (ولا متوسطه في العنوان).
export function printRosterPlain(payload) {
  printTable({ ...payload, plain: true });
}

function printTable({ schedule, people, calendar, table, codes, coverage, plain }) {
  const rows = rosterRows({ people, calendar, table, codes, coverage, plain });
  const body = rows
    .map((row, index) => {
      const isTotal = index > people.length;
      return `<tr style="${isTotal ? 'background:#f1f5f9;font-weight:bold;' : ''}">${row
        .map(
          (cell, column) =>
            `<td style="border:1px solid #94a3b8;padding:2px 3px;text-align:center;font-size:9px;${
              column === 0 ? 'text-align:right;font-weight:bold;white-space:nowrap;' : ''
            }">${String(cell)}</td>`
        )
        .join('')}</tr>`;
    })
    .join('');
  const subtitle = plain
    ? `جروب ${schedule.group} · عدد الأشخاص ${people.length}`
    : `جروب ${schedule.group} · عدد الأشخاص ${people.length} · متوسط الرضا الحقيقي ${schedule.overall_satisfaction || 0}%`;
  const html = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8" />
<title>نوبتجيات ${schedule.month}/${schedule.year}</title>
<style>
  @page { size: A4 landscape; margin: 8mm; }
  body { font-family: Cairo, Arial, sans-serif; direction: rtl; color: #0f172a; }
  h1 { font-size: 14px; margin: 0 0 2px; }
  p { font-size: 10px; margin: 0 0 6px; }
  table { border-collapse: collapse; width: 100%; }
</style></head><body>
<h1>جدول نوبتجيات ${schedule.department || ''} — ${MONTHS[(schedule.month || 1) - 1]} ${schedule.year}</h1>
<p>${subtitle}</p>
<table dir="rtl">${body}</table>
</body></html>`;
  const win = window.open('', '_blank');
  if (!win) return;
  win.document.write(html);
  win.document.close();
  win.focus();
  win.print();
}