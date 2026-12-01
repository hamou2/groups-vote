const NUM = 'ar-EG-u-nu-latn';

export const ARABIC_MONTHS = [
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

export function monthName(month) {
  const index = (Number(month) - 1 + 12) % 12;
  return ARABIC_MONTHS[index] || '';
}

export function monthYearLabel(month, year) {
  return `${monthName(month)} ${Number(year) || ''}`.trim();
}

export function safeDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateTime(value, timeZone) {
  const date = safeDate(value);
  if (!date) return '—';
  return new Intl.DateTimeFormat(NUM, {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: timeZone || undefined,
  }).format(date);
}

export function formatDate(value, timeZone) {
  const date = safeDate(value);
  if (!date) return '—';
  return new Intl.DateTimeFormat(NUM, {
    dateStyle: 'full',
    timeZone: timeZone || undefined,
  }).format(date);
}

export function formatTime(value, timeZone) {
  const date = safeDate(value);
  if (!date) return '—';
  return new Intl.DateTimeFormat(NUM, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: timeZone || undefined,
  }).format(date);
}

export function formatClock(value, timeZone) {
  const date = safeDate(value);
  if (!date) return '—';
  try {
    return new Intl.DateTimeFormat(NUM, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      fractionalSecondDigits: 3,
      hour12: false,
      timeZone: timeZone || undefined,
    }).format(date);
  } catch (error) {
    return formatTime(value, timeZone);
  }
}

export function countdownParts(remainingMs) {
  const safe = Math.max(0, Number(remainingMs) || 0);
  const totalSeconds = Math.floor(safe / 1000);
  return {
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
    ended: safe <= 0,
  };
}