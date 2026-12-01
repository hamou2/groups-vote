// نسخة الواجهة من فهم رغبات الكلام الحر (نفس منطق السيرفر في base44/shared/wishText.ts).

const AR_DIGITS = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

const WEEKDAYS = [
  ['الاحد', 0],
  ['الاثنين', 1],
  ['الثلاثاء', 2],
  ['الاربعاء', 3],
  ['الخميس', 4],
  ['الجمعه', 5],
  ['السبت', 6],
];

const LEAVE_WORDS = [
  'اجازه', 'مسافر', 'مسافره', 'سفر', 'مش موجود', 'غير موجود', 'لا استطيع',
  'مش قادر', 'مش هقدر', 'مش هينفع', 'ممنوع', 'ظروف', 'مرض', 'مريض', 'مريضه',
  'عمليه', 'مش متاح', 'غياب', 'معذور', 'عذر',
];

const AVOID_WORDS = [
  'مش بحب', 'لا احب', 'مش حابب', 'بلاش', 'اتجنب', 'تجنب', 'بعيد عن',
  'بعد عن', 'مش عايز', 'مش عاوز', 'اكره', 'مش مفضل', 'مش مرتاح', 'بدون',
];

const PREFER_WORDS = [
  'افضل', 'يفضل', 'بفضل', 'عايز', 'عاوز', 'احب', 'ارغب', 'نفسي', 'اتمنى',
  'مفضل', 'حابب', 'مرتاح', 'اريح', 'اقرب',
];

const RANGE_WORDS = ['الي', 'الى', 'لحد', 'حتي', 'ل', '~', '-'];
const SKIP_BEFORE = ['شهر', 'سنه', 'عدد', 'شفت', 'شفتات', 'نوبتجي', 'نوبتجيات', 'ساعه', 'ساعات'];
const SKIP_AFTER = ['شفت', 'شفتات', 'نوبتجي', 'نوبتجيه', 'ساعه', 'ساعات', 'شهر', 'سنه'];

function normalize(text) {
  return String(text || '')
    .replace(/[٠-٩۰-۹]/g, (digit) => AR_DIGITS[digit] || digit)
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase();
}

function detectKind(segment) {
  if (LEAVE_WORDS.some((word) => segment.includes(word))) return 'leave';
  if (AVOID_WORDS.some((word) => segment.includes(word))) return 'avoid';
  if (PREFER_WORDS.some((word) => segment.includes(word))) return 'prefer';
  return '';
}

// كلمات الشفتات: الحرف الإنجليزي، الحرف العربي، والكلام الدارج (لونج = صباحي، نايت = ليلي).
const SHIFT_WORDS = {
  l: 'L',
  n: 'N',
  م: 'L',
  س: 'N',
  لونج: 'L',
  لونق: 'L',
  صباحي: 'L',
  صباح: 'L',
  الصبح: 'L',
  صبح: 'L',
  نايت: 'N',
  ليلي: 'N',
  ليل: 'N',
  الليل: 'N',
  بالليل: 'N',
};

function tokensOf(segment) {
  return segment.split(/[^a-z0-9\u0600-\u06FF]+/).filter(Boolean);
}

function detectShift(segment) {
  for (const token of tokensOf(segment)) {
    if (SHIFT_WORDS[token]) return SHIFT_WORDS[token];
    if (token.includes('نايت') || token.includes('ليلي') || token.includes('ليل')) return 'N';
    if (token.includes('صباح') || token.includes('لونج') || token.includes('صبح')) return 'L';
  }
  return '';
}

// كل صيغة تربط اليوم بالشفت: L1 أو N15 أو 1-L أو 1 L أو «1 لونج» أو «لونج 1».
function shiftPairsInSegment(segment, calendar) {
  const pairs = [];
  const tokens = tokensOf(segment);
  const push = (day, code) => {
    if (!code || !day) return;
    const item = calendar.find((entry) => entry.day === day);
    if (item) pairs.push([item.date, code]);
  };
  tokens.forEach((token, index) => {
    const letterFirst = /^([lnمس])(\d{1,2})$/.exec(token);
    if (letterFirst) {
      push(Number(letterFirst[2]), SHIFT_WORDS[letterFirst[1]]);
      return;
    }
    const dayFirst = /^(\d{1,2})([lnمس])$/.exec(token);
    if (dayFirst) {
      push(Number(dayFirst[1]), SHIFT_WORDS[dayFirst[2]]);
      return;
    }
    const code = SHIFT_WORDS[token];
    if (!code) return;
    const previous = /^(\d{1,2})$/.exec(tokens[index - 1] || '');
    const next = /^(\d{1,2})$/.exec(tokens[index + 1] || '');
    if (previous) push(Number(previous[1]), code);
    else if (next) push(Number(next[1]), code);
  });
  return pairs;
}

function datesInSegment(segment, calendar) {
  const found = [];
  const dateSet = new Set(calendar.map((item) => item.date));
  const month = calendar.length ? String(calendar[0].date).slice(0, 7) : '';
  const maxDay = calendar.length;
  let rest = segment;

  rest = rest.replace(/(\d{4})-(\d{1,2})-(\d{1,2})/g, (match, y, m, d) => {
    const date = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (dateSet.has(date)) found.push(date);
    return ' ';
  });

  rest = rest.replace(/(\d{1,2})\s*\/\s*(\d{1,2})/g, (match, d, m) => {
    const date = `${month}-${String(d).padStart(2, '0')}`;
    if (Number(m) === Number(month.slice(5, 7)) && dateSet.has(date)) found.push(date);
    return ' ';
  });

  rest = rest.replace(/(\d)\s*[-–]\s*(\d)/g, '$1 الي $2');
  // "5 و6 و7": نفصل الأرقام الملتصقة بحرف العطف عشان كل يوم يتقرأ لوحده.
  rest = rest.replace(/(\d)\s*و(?=\s*\d)/g, '$1 و ');
  const tokens = rest.split(/\s+/).filter(Boolean);

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    const number = /^(\d{1,2})$/.exec(token);
    if (number) {
      const value = Number(number[1]);
      const before = tokens[index - 1] || '';
      const after = tokens[index + 1] || '';
      const skip = SKIP_BEFORE.includes(before) || SKIP_AFTER.includes(after);
      if (!skip && value >= 1 && value <= maxDay) {
        if (RANGE_WORDS.includes(after)) {
          const end = /^(\d{1,2})$/.exec(tokens[index + 2] || '');
          if (end) {
            const to = Math.min(Number(end[1]), maxDay);
            const from = Math.max(1, Math.min(value, to));
            for (let day = from; day <= to; day += 1) {
              const item = calendar.find((entry) => entry.day === day);
              if (item) found.push(item.date);
            }
            index += 2;
            continue;
          }
        }
        const item = calendar.find((entry) => entry.day === value);
        if (item) found.push(item.date);
      }
    }
    const weekday = WEEKDAYS.find(([name]) => token.includes(name));
    if (weekday) {
      calendar
        .filter((entry) => Number(entry.weekday) === weekday[1])
        .forEach((entry) => found.push(entry.date));
    }
  }

  return found;
}

export function parseNoteWishes(note, calendar) {
  const days = Array.isArray(calendar) ? calendar : [];
  const result = { leave: [], prefer: [], avoid: [], shifts: [], shiftDays: {} };
  if (!note || !days.length) return result;

  const add = (bucket, date) => {
    if (date && !result[bucket].includes(date)) result[bucket].push(date);
  };

  let lastKind = 'prefer';
  normalize(note)
    .split(/[\n،,.;؛:|!؟?()[\]]+/)
    .forEach((raw) => {
      const segment = raw.trim();
      if (!segment) return;
      const detected = detectKind(segment);
      if (detected) lastKind = detected;
      const kind = detected || lastKind;
      // رموز زي L1 أو 1-L أو «1 لونج» معناها «عايز الشفت ده في اليوم ده»،
      // إلا لو الكلام نفسه نهي أو إجازة فبنحتفظ باليوم كرغبة سلبية بس.
      if (detected !== 'leave' && detected !== 'avoid') {
        shiftPairsInSegment(segment, days).forEach(([date, code]) => {
          result.shiftDays[date] = code;
          add('prefer', date);
        });
      }
      const dates = datesInSegment(segment, days);
      dates.forEach((date) => add(kind, date));
      if (kind === 'prefer') {
        const shift = detectShift(segment);
        if (shift) {
          // الشفت المرتبط بأيام محددة يتحسب لكل يوم لوحده، مش شفت مفضل عام.
          if (!dates.length && !result.shifts.includes(shift)) result.shifts.push(shift);
          dates.forEach((date) => {
            if (!result.shiftDays[date]) result.shiftDays[date] = shift;
          });
        }
      }
    });

  return result;
}

export function personWishes(person, calendar) {
  const parsed = parseNoteWishes(person && person.note, calendar);
  const merge = (structured, text) => {
    const base = Array.isArray(structured) ? structured.map(String) : [];
    return Array.from(new Set([...base, ...text]));
  };
  return {
    leave_dates: merge(person && person.leave_dates, parsed.leave),
    prefer_dates: merge(person && person.prefer_dates, parsed.prefer),
    avoid_dates: merge(person && person.avoid_dates, parsed.avoid),
    preferred_shift: (person && person.preferred_shift) || parsed.shifts[0] || '',
    shift_days: parsed.shiftDays,
    text_leave: parsed.leave,
    text_prefer: parsed.prefer,
    text_avoid: parsed.avoid,
    text_shift: parsed.shifts[0] || '',
  };
}