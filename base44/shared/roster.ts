// منطق الروستر المشترك على السيرفر: التقويم، التغطية، فحص الجدوى، التحقق، الرضا، والإصلاح المحلي.
// كل الحسابات هنا بالكود (مش بالـAI) عشان تكون صحيحة ومتكررة بنفس النتيجة.

import { personWishes } from './wishText.ts';

// وزن رغبة الكلام أعلى من رغبة القوائم: القواعد أولًا، ثم الكلام، ثم الأيام/الشفتات.
export const TEXT_WEIGHT = 3;

export const WEEKDAY_NAMES = [
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];

// م = L (صباحي) و س = N (نايت): نفس الشفت بالعربي والإنجليزي.
export const SHIFT_ALIASES: Record<string, string> = { م: 'L', س: 'N' };

export function canonicalShift(key: unknown): string {
  const raw = String(key || '').trim().slice(0, 4);
  return SHIFT_ALIASES[raw] || raw;
}

export const DEFAULT_CODES = [
  { key: 'L', name: 'صباحي (م)', color: '#1d4ed8', shift_type: 'day' },
  { key: 'N', name: 'نايت (س)', color: '#4338ca', shift_type: 'night' },
];

const pad2 = (value) => String(value).padStart(2, '0');

export function daysInMonth(year, month) {
  const y = Number(year);
  const m = Number(month);
  if (!y || !m || m < 1 || m > 12) return 0;
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function buildCalendar(year, month, daysCount) {
  const real = daysInMonth(year, month);
  const requested = Number(daysCount) || real;
  const total = Math.max(1, Math.min(real, requested));
  const calendar = [];
  for (let day = 1; day <= total; day += 1) {
    const weekday = new Date(Date.UTC(Number(year), Number(month) - 1, day)).getUTCDay();
    calendar.push({
      day,
      date: `${year}-${pad2(month)}-${pad2(day)}`,
      weekday,
      weekday_name: WEEKDAY_NAMES[weekday],
    });
  }
  return calendar;
}

export function codesOf(settings) {
  const raw = settings && Array.isArray(settings.codes) ? settings.codes : [];
  const seen = new Set();
  const codes = [];
  raw.forEach((code) => {
    const key = canonicalShift(code && code.key);
    if (!key || seen.has(key)) return;
    seen.add(key);
    codes.push({
      key,
      name: String((code && code.name) || key).slice(0, 30),
      color: String((code && code.color) || '#1d4ed8').slice(0, 20),
      shift_type: code && code.shift_type === 'night' ? 'night' : 'day',
    });
  });
  return codes.length ? codes : DEFAULT_CODES;
}

export function emptyCounts(codes) {
  const counts = {};
  codes.forEach((code) => {
    counts[code.key] = 0;
  });
  return counts;
}

// قيود اليوم: أقل عدد لكل نوع شفت = 2، وأقصى عدد أشخاص في اليوم = 5،
// والحد المطلق 6 — بنسمح بيه بس لما مجموع الشفتات المطلوب مش داخل في 5 في اليوم.
export const DAY_MIN_PER_CODE = 2;
export const DAY_MAX_PEOPLE = 5;
export const DAY_HARD_MAX_PEOPLE = 6;

// صف اليوم بالقواعد: أي نوع شغّال لازم يكون 2 على الأقل، ومجموع اليوم 5 كأقصى.
export function normalizeDayRow(row: any, codes: any[]) {
  const out: Record<string, number> = {};
  codes.forEach((code) => {
    const value = Math.max(0, Math.round(Number(row && row[code.key]) || 0));
    out[code.key] = value > 0 ? Math.max(DAY_MIN_PER_CODE, value) : 0;
  });
  let active = codes.filter((code) => out[code.key] > 0);
  // لو الأنواع الشغّالة أكتر من الحد اليومي، نسيب الأكبر ونسقّط الأصغر.
  while (
    active.length > 1 &&
    active.reduce((sum, code) => sum + out[code.key], 0) > DAY_HARD_MAX_PEOPLE
  ) {
    const smallest = active.reduce(
      (best, code) => (out[code.key] < out[best.key] ? code : best),
      active[0]
    );
    out[smallest.key] = 0;
    active = active.filter((code) => code.key !== smallest.key);
  }
  let total = active.reduce((sum, code) => sum + out[code.key], 0);
  let guard = 0;
  while (total > DAY_HARD_MAX_PEOPLE && guard < 200) {
    guard += 1;
    const biggest = active.reduce(
      (best, code) => (out[code.key] > out[best.key] ? code : best),
      active[0]
    );
    if (out[biggest.key] <= DAY_MIN_PER_CODE) break;
    out[biggest.key] -= 1;
    total -= 1;
  }
  return out;
}

// الحد الافتراضي لشفتات النوع الواحد للشخص في الشهر (م = L أو س = N).
export const DEFAULT_MAX_PER_CODE = 8;

export function maxPerCodeOf(settings: any): number {
  // في وضع التوزيع الحر: مسموح للشخص ياخد أكتر من 8 من نفس النوع عشان رغبته تتحقق،
  // بس مش كل شفتاته نوع واحد (12 كلهم نايت ممنوع).
  if (aiFree(settings)) {
    const perPerson = Number(settings && settings.shifts_per_person) || 12;
    return Math.max(DEFAULT_MAX_PER_CODE, perPerson - 1);
  }
  const value = Number(settings && settings.max_per_code);
  return value > 0 ? value : DEFAULT_MAX_PER_CODE;
}

// المغترب: أيام عمله لازم تكون بلوك متصل ورا بعض (الجمعة/السبت والأيام الفاضية مش بتقطعه).
export function isExpat(person: any): boolean {
  return Boolean(person && person.is_expat);
}

// أيام الشغل المتاحة للشخص: أيام فيها تغطية ومش في إجازته.
export function expatAvailableDays(person: any, coverage: any, calendar: any[]) {
  const leaves = Array.isArray(person && person.leave_dates) ? person.leave_dates : [];
  return (calendar || [])
    .filter((item: any) => {
      const row = coverage && coverage[String(item.day)];
      return !row || coverageTotal({ [item.day]: row }) > 0;
    })
    .filter((item: any) => !leaves.includes(item.date))
    .map((item: any) => item.day);
}

export function expatBlockError(person: any, row: any, coverage: any, calendar: any[]) {
  if (!isExpat(person)) return '';
  const available = expatAvailableDays(person, coverage, calendar);
  const table = row || {};
  const worked = available.filter((day: number) => table[String(day)]);
  if (worked.length < 2) return '';
  const first = available.indexOf(worked[0]);
  const last = available.indexOf(worked[worked.length - 1]);
  if (last - first + 1 === worked.length) return '';
  const gap = available.slice(first, last + 1).find((day: number) => !table[String(day)]);
  return `${person.name}: مغترب وأيامه لازم تكون ورا بعض — اليوم ${gap} فاضي في وسط البلوك`;
}

// خطة أنواع الشفتات في بلوك المغترب حسب اللي طلبه بأرقام (مثال: «6 لونج و6 نايت»).
// النهار دايمًا قبل الليل، لأن ممنوع نهار بعد نايت.
export function expatBlockPlan({ person, size, codes, maxPerCode }: any): string[] {
  const raw = (person && person.shift_counts) || {};
  const list = codes || [];
  const keys = list.map((code: any) => code.key);
  const counts: Record<string, number> = {};
  let asked = 0;
  keys.forEach((key: string) => {
    counts[key] = Math.max(0, Math.round(Number(raw[key]) || 0));
    asked += counts[key];
  });
  const askedKeys = keys.filter((key: string) => counts[key] > 0);
  if (!size) return [];
  // المغترب: لو مش كاتب توزيع بأرقام، بنقسّم شفتاته بالتساوي على الأنواع
  // (6 لونج و6 نايت مثلًا) بدل ما ياخد نوع واحد بس.
  if (askedKeys.length < 2) {
    keys.forEach((key: string) => {
      counts[key] = 0;
    });
    const each = Math.floor(size / keys.length);
    keys.forEach((key: string) => {
      counts[key] = each;
    });
    let rest = size - each * keys.length;
    keys.forEach((key: string) => {
      if (rest <= 0) return;
      counts[key] += 1;
      rest -= 1;
    });
    asked = size;
  }
  let diff = size - asked;
  if (diff > 0) {
    const biggest = askedKeys.reduce(
      (best: string, key: string) => (counts[key] > counts[best] ? key : best),
      askedKeys[0]
    );
    counts[biggest] += diff;
  }
  let guard = 0;
  while (diff < 0 && guard < 100) {
    guard += 1;
    const biggest = keys.reduce(
      (best: string, key: string) => (counts[key] > counts[best] ? key : best),
      keys[0]
    );
    if (counts[biggest] <= 0) break;
    counts[biggest] -= 1;
    diff += 1;
  }
  // ممنوع أي نوع يعدي الحد الأقصى، والزيادة بتروح للنوع التاني.
  if (maxPerCode > 0) {
    keys.forEach((key: string) => {
      if (counts[key] <= maxPerCode) return;
      const extra = counts[key] - maxPerCode;
      counts[key] = maxPerCode;
      const other = keys.find((item: string) => item !== key);
      if (other) counts[other] += extra;
    });
  }
  const order = [
    ...list.filter((code: any) => code.shift_type !== 'night'),
    ...list.filter((code: any) => code.shift_type === 'night'),
  ].map((code: any) => code.key);
  const plan: string[] = [];
  order.forEach((key: string) => {
    for (let index = 0; index < (counts[key] || 0); index += 1) plan.push(key);
  });
  while (plan.length < size) plan.push(plan[plan.length - 1] || order[0] || '');
  return plan.slice(0, size);
}

// هل صف الشخص ملتزم بحد الشفتات لكل نوع؟ (الاستثناء بيكون لكل شخص على حدة).
export function capOk(person: any, row: any, codes: any[], maxPerCode: number): boolean {
  if (!person || person.allow_extra_shifts) return true;
  for (const code of codes) {
    let count = 0;
    Object.keys(row || {}).forEach((key) => {
      if (row[key] === code.key) count += 1;
    });
    if (count > maxPerCode) return false;
  }
  return true;
}

export function dayPlan(date, weekday, settings) {
  const holidays = settings && Array.isArray(settings.holidays) ? settings.holidays : [];
  const holiday = holidays.find((item) => item && item.date === date);
  if (holiday) {
    return {
      kind: 'holiday',
      effect: holiday.effect || 'none',
      coverage: holiday.coverage || {},
    };
  }
  const weekendDays =
    settings && Array.isArray(settings.weekend_days) ? settings.weekend_days.map(Number) : [];
  if (weekendDays.includes(Number(weekday))) {
    return {
      kind: 'weekend',
      effect: (settings && settings.weekend_effect) || 'none',
      coverage: (settings && settings.weekend_coverage) || {},
    };
  }
  return {
    kind: 'normal',
    effect: 'normal',
    coverage: (settings && settings.default_coverage) || {},
  };
}

export function buildCoverage(settings, calendar) {
  const codes = codesOf(settings);
  const coverage = {};
  calendar.forEach(({ day, date, weekday }) => {
    const plan = dayPlan(date, weekday, settings);
    const counts = emptyCounts(codes);
    if (plan.effect !== 'none') {
      Object.entries(plan.coverage || {}).forEach(([key, value]) => {
        if (key in counts) counts[key] = Math.max(0, Number(value) || 0);
      });
    }
    coverage[String(day)] = normalizeDayRow(counts, codes);
  });
  return coverage;
}

export function coverageTotal(coverage) {
  if (!coverage) return 0;
  return Object.values(coverage).reduce(
    (sum, row) =>
      sum + Object.values(row || {}).reduce((inner, value) => inner + (Number(value) || 0), 0),
    0
  );
}

// تغطية اليوم مشتقّة من الجدول نفسه: عدد كل نوع في كل يوم زي ما اتعمل فعليًا.
export function coverageFromTable({ schedule, people, settings, calendar }: any) {
  const codes = codesOf(settings);
  const coverage = {};
  (calendar || []).forEach((item: any) => {
    const counts = emptyCounts(codes);
    (people || []).forEach((person: any) => {
      const code = ((schedule || {})[person.id] || {})[String(item.day)];
      if (code && counts[code] !== undefined) counts[code] += 1;
    });
    coverage[String(item.day)] = counts;
  });
  return coverage;
}

export type Flexibility = {
  mode: 'fixed' | 'manual' | 'ai';
  delta: number;
  days_limit: number;
  days: number[];
  count: number;
};

export function cleanFlex(raw: any): Flexibility {
  const mode = raw && ['fixed', 'manual', 'ai'].includes(raw.mode) ? raw.mode : 'fixed';
  const days = Array.isArray(raw && raw.days)
    ? [...new Set(raw.days.map(Number).filter((day: number) => day >= 1 && day <= 31))]
    : [];
  // في وضع «الذكاء الاصطناعي يوزّعها» مفيش حدود يختارها المستخدم: هو حر يغيّر أي يوم باللي يحتاجه.
  const free = mode === 'ai';
  return {
    mode,
    delta: free ? 60 : Math.max(1, Math.min(2, Number(raw && raw.delta) || 1)),
    days_limit: free ? 31 : Math.max(1, Math.min(2, Number(raw && raw.days_limit) || 1)),
    days: days.sort((a, b) => a - b),
    count: Math.max(0, Math.min(60, Number(raw && raw.count) || 0)),
  };
}

// وضع التوزيع بالذكاء الاصطناعي: مفيش أي حد رقمي مفروض عليه — هو اللي يوازن بنفسه.
export function aiFree(settings: any): boolean {
  return cleanFlex(settings && settings.flexibility).mode === 'ai';
}

// ثوابت الجدول: ممنوع أكثر من 3 أيام عمل في الأسبوع الواحد لأي شخص.
export const WEEKLY_MAX_DAYS = 3;

// رقم الأسبوع لكل يوم (الأسبوع يبدأ من الأحد) عشان نحسب أيام العمل في الأسبوع.
export function weekIndexOf(calendar: any[]): Record<number, number> {
  const map: Record<number, number> = {};
  if (!calendar || !calendar.length) return map;
  const offset = Number(calendar[0].weekday) || 0;
  calendar.forEach((item: any) => {
    map[item.day] = Math.floor((Number(item.day) - 1 + offset) / 7);
  });
  return map;
}

export function maxConsecutiveOf(settings: any, person?: any): number {
  // المغترب مفيش عليه حد للأيام المتتالية: أيامه بلوك واحد لحد إجازته.
  if (isExpat(person)) return Number.MAX_SAFE_INTEGER;
  // في وضع التوزيع بالذكاء الاصطناعي الحد ثابت: 3 أيام.
  if (aiFree(settings)) return WEEKLY_MAX_DAYS;
  const value = Number(settings && settings.max_consecutive);
  return value > 0 ? value : 3;
}

export function weeklyMaxOf(settings: any, person?: any): number {
  // المغترب مفيش عليه حد أسبوعي.
  if (isExpat(person)) return Number.MAX_SAFE_INTEGER;
  // الحد الأسبوعي ثابت في وضع التوزيع بالذكاء الاصطناعي، ومفتوح في باقي الأوضاع.
  return aiFree(settings) ? WEEKLY_MAX_DAYS : Number.MAX_SAFE_INTEGER;
}

function rowOf(source: any, codes: any[]) {
  const out: Record<string, number> = {};
  codes.forEach((code) => {
    out[code.key] = Math.max(0, Number(source && source[code.key]) || 0);
  });
  return out;
}

function rescaleRow(row: any, target: number, codes: any[]) {
  const out = rowOf(row, codes);
  const total = () => codes.reduce((sum, code) => sum + out[code.key], 0);
  let guard = 0;
  while (total() !== target && guard < 500) {
    guard += 1;
    if (total() < target) {
      const pick = codes.reduce((best, code) => (out[code.key] < out[best.key] ? code : best), codes[0]);
      out[pick.key] += 1;
    } else {
      const pick = codes.reduce((best, code) => (out[code.key] > out[best.key] ? code : best), codes[0]);
      if (out[pick.key] <= 0) break;
      out[pick.key] -= 1;
    }
  }
  return out;
}

// التغطية النهائية: أساس + أيام مختلفة (أنا أختارها أو الذكاء الاصطناعي يقترحها) + موازنة باقي الأيام للمطلوب.
export function resolveFlexCoverage({ settings, calendar, declared, required }: any) {
  const codes = codesOf(settings);
  const flex = cleanFlex(settings && settings.flexibility);
  const source =
    settings && settings.coverage && Object.keys(settings.coverage).length
      ? settings.coverage
      : buildCoverage(settings, calendar);
  const coverage: Record<string, any> = {};
  calendar.forEach((item: any) => {
    coverage[String(item.day)] = rowOf(source[String(item.day)], codes);
  });
  const dayTotal = (day: number) =>
    codes.reduce((sum, code) => sum + (coverage[String(day)][code.key] || 0), 0);
  const fixed = new Set<number>();

  if (flex.mode === 'manual') {
    flex.days.forEach((day) => {
      if (!coverage[String(day)] || dayTotal(day) === 0) return;
      coverage[String(day)] = rescaleRow(coverage[String(day)], flex.count, codes);
      fixed.add(day);
    });
  } else if (flex.mode === 'ai' && declared && typeof declared === 'object') {
    // الذكاء الاصطناعي ممكن يكتب رقم كلي لليوم أو عدد لكل نوع على حدة:
    // {"5": 5} أو {"5": {"L": 2, "N": 3}} — والتاني هو اللي بيسمح بزيادة نوع عن التاني.
    const clampRow = (row: any) => {
      const out: any = {};
      codes.forEach((code) => {
        out[code.key] = Math.min(60, Math.max(0, Number(row[code.key]) || 0));
      });
      return out;
    };
    const picked = calendar
      .map((item: any) => item.day)
      .filter((day: number) => dayTotal(day) > 0 && declared[String(day)] !== undefined)
      .map((day: number) => {
        const raw = declared[String(day)];
        const row = raw && typeof raw === 'object' ? clampRow(rowOf(raw, codes)) : null;
        const target = row
          ? codes.reduce((sum, code) => sum + row[code.key], 0)
          : Math.max(0, Math.min(60, Math.round(Number(raw) || 0)));
        return { day, row, target };
      })
      .filter((item: any) => {
        const diff = Math.abs(item.target - dayTotal(item.day));
        return diff >= 1 && diff <= flex.delta;
      })
      .sort((a: any, b: any) => Math.abs(b.target - dayTotal(b.day)) - Math.abs(a.target - dayTotal(a.day)))
      .slice(0, flex.days_limit);
    // أيام الذكاء الاصطناعي بتتقفل زي ما هو حددها (ممكن 3 نايت في يوم)،
    // والباقي بيتوازن عليها عشان مجموع الشفتات يفضل مظبوط.
    picked.forEach((item: any) => {
      coverage[String(item.day)] = item.row
        ? item.row
        : rescaleRow(coverage[String(item.day)], item.target, codes);
      fixed.add(item.day);
    });
  }

  const need = Number(required) || 0;
  const days = calendar.map((item: any) => item.day);
  // أيام الإجازة (الجمعة/السبت) والأعياد اللي تغطيتها صفر: مفيش شفتات فيها، والتوزيع بيتخطاها.
  const closed = new Set(
    calendar
      .filter((item: any) => dayPlan(item.date, item.weekday, settings).effect === 'none')
      .map((item: any) => item.day)
  );
  // أي تغطية قديمة محفوظة على يوم إجازة بتتشال، عشان اليوم يفضل فاضي بالكامل.
  closed.forEach((day: number) => {
    coverage[String(day)] = rowOf({}, codes);
    fixed.delete(day);
  });
  const workable = days.filter((day: number) => !closed.has(day));
  const usable = workable.length ? workable : days;
  // لو كل أيام العمل اتحددت، نسمح بالتوازن عليها برضه عشان مجموع الشفتات يظبط.
  if (usable.length && usable.every((day: number) => fixed.has(day))) fixed.clear();
  const open = usable.filter((day: number) => !fixed.has(day) && dayTotal(day) > 0);
  const pool = open.length ? open : usable.filter((day: number) => !fixed.has(day));
  const weekOf = weekIndexOf(calendar);
  const weekTotal = (index: number) =>
    days.reduce((sum: number, day: number) => (weekOf[day] === index ? sum + dayTotal(day) : sum), 0);
  const weekDays: Record<number, number> = {};
  days.forEach((day: number) => {
    if (dayTotal(day) <= 0) return;
    const index = weekOf[day];
    weekDays[index] = (weekDays[index] || 0) + 1;
  });
  const activeDays = (index: number) => Math.max(1, weekDays[index] || 0);
  // التوازن بيحصل على مستوى الأسبوع الأول (بنسبة الأيام) وبعدين اليوم،
  // عشان مفيش أسبوع يتحمّل أكتر من طاقته.
  const choose = (sign: number) =>
    pool.reduce((best: number, day: number) => {
      const weekDay = weekOf[day];
      const weekBest = weekOf[best];
      if (weekDay !== weekBest) {
        const left = weekTotal(weekDay) * activeDays(weekBest);
        const right = weekTotal(weekBest) * activeDays(weekDay);
        if (left !== right) return sign * left < sign * right ? day : best;
      }
      const totalDay = dayTotal(day);
      const totalBest = dayTotal(best);
      if (totalDay !== totalBest) return sign * totalDay < sign * totalBest ? day : best;
      return best;
    }, pool[0]);
  let diff = need > 0 ? need - coverageTotal(coverage) : 0;
  let guard = 0;
  while (diff !== 0 && pool.length && guard < 20000) {
    guard += 1;
    const day = choose(diff > 0 ? 1 : -1);
    const row = coverage[String(day)];
    if (diff > 0) {
      const pick = codes.reduce((best, code) => (row[code.key] < row[best.key] ? code : best), codes[0]);
      row[pick.key] += 1;
      diff -= 1;
    } else {
      const pick = codes.reduce((best, code) => (row[code.key] > row[best.key] ? code : best), codes[0]);
      if (row[pick.key] <= 0) break;
      row[pick.key] -= 1;
      diff += 1;
    }
  }
  return capBalancedCoverage({ coverage, codes, calendar, required: need, closed });
}

// موازنة التغطية بالقواعد: أقل 2 لكل نوع في اليوم، وأقصى 5 أشخاص في اليوم.
function capBalancedCoverage({ coverage, codes, calendar, required, closed }: any) {
  const days = (calendar || [])
    .map((item: any) => item.day)
    .filter((day: number) => !(closed && closed.has(day)));
  const total = (day: number) =>
    codes.reduce((sum: number, code: any) => sum + (Number(coverage[String(day)][code.key]) || 0), 0);
  days.forEach((day: number) => {
    coverage[String(day)] = normalizeDayRow(coverage[String(day)], codes);
  });
  let diff = Number(required) - days.reduce((sum: number, day: number) => sum + total(day), 0);
  let guard = 0;
  while (diff !== 0 && days.length && guard < 20000) {
    guard += 1;
    if (diff > 0) {
      const open = days.filter(
        (day: number) => total(day) > 0 && total(day) < DAY_HARD_MAX_PEOPLE
      );
      if (!open.length) break;
      const day = open.reduce(
        (best: number, item: number) => (total(item) < total(best) ? item : best),
        open[0]
      );
      const row = coverage[String(day)];
      const pick = codes
        .filter((code: any) => row[code.key] > 0)
        .reduce((best: any, code: any) => (row[code.key] < row[best.key] ? code : best), codes[0]);
      row[pick.key] += 1;
      diff -= 1;
    } else {
      const open = days.filter(
        (day: number) =>
          total(day) >
          DAY_MIN_PER_CODE * codes.filter((code: any) => coverage[String(day)][code.key] > 0).length
      );
      if (!open.length) break;
      const day = open.reduce(
        (best: number, item: number) => (total(item) > total(best) ? item : best),
        open[0]
      );
      const row = coverage[String(day)];
      const pick = codes
        .filter((code: any) => row[code.key] > DAY_MIN_PER_CODE)
        .reduce((best: any, code: any) => (row[code.key] > row[best.key] ? code : best), null);
      if (!pick) break;
      row[pick.key] -= 1;
      diff += 1;
    }
  }
  return coverage;
}

export function feasibility(coverage, peopleCount, settings) {
  const perPerson = Number((settings && settings.shifts_per_person) || 0);
  const required = Math.max(0, Number(peopleCount) || 0) * Math.max(0, perPerson);
  const available = coverageTotal(coverage);
  return { required, available, diff: available - required, ok: available === required };
}

// يعدّل التغطية بزيادة/نقصان على الأيام المفتوحة لحد ما تتساوى مع المطلوب.
export function suggestCoverage(coverage, settings, required) {
  const codes = codesOf(settings);
  const out = JSON.parse(JSON.stringify(coverage || {}));
  const days = Object.keys(out).sort((a, b) => Number(a) - Number(b));
  if (!days.length || !codes.length) return out;
  const dayTotal = (day) => coverageTotal({ [day]: out[day] });
  const active = days.filter((day) => dayTotal(day) > 0);
  const pool = active.length ? active : days;
  // كل يوم بيبدأ بالقواعد: أقل 2 لكل نوع وأقصى 5 أشخاص.
  pool.forEach((day) => {
    out[day] = normalizeDayRow(out[day], codes);
  });
  let diff = Number(required) - coverageTotal(out);
  let guard = 0;
  while (diff !== 0 && guard < 50000) {
    guard += 1;
    // التوزيع بيتم على الأقل/الأكثر حمولة عشان الأيام تفضل متوازنة ومفيش أيام تتفرّغ.
    if (diff > 0) {
      const open = pool.filter(
        (day) => dayTotal(day) > 0 && dayTotal(day) < DAY_HARD_MAX_PEOPLE
      );
      if (!open.length) break;
      const day = open.reduce(
        (best, item) => (dayTotal(item) < dayTotal(best) ? item : best),
        open[0]
      );
      const row = out[day];
      const pick = codes
        .filter((code) => row[code.key] > 0)
        .reduce((best, code) => (row[code.key] < row[best.key] ? code : best), codes[0]);
      row[pick.key] += 1;
      diff -= 1;
    } else {
      const open = pool.filter((day) =>
        codes.some((code) => (Number((out[day] || {})[code.key]) || 0) > DAY_MIN_PER_CODE)
      );
      if (!open.length) break;
      const day = open.reduce(
        (best, item) => (dayTotal(item) > dayTotal(best) ? item : best),
        open[0]
      );
      const row = out[day];
      const pick = codes
        .filter((code) => row[code.key] > DAY_MIN_PER_CODE)
        .reduce((best, code) => (row[code.key] > row[best.key] ? code : best), null);
      if (!pick) break;
      row[pick.key] -= 1;
      diff += 1;
    }
  }
  return out;
}

export function validateRoster({ schedule, people, coverage, settings, calendar }) {
  const errors = [];
  const codes = codesOf(settings);
  const meta = {};
  codes.forEach((code) => {
    meta[code.key] = code;
  });
  const perPerson = Number((settings && settings.shifts_per_person) || 0);
  const weekOf = weekIndexOf(calendar);
  const restAfterNight = !(settings && settings.rest_after_night === false);
  const days = calendar.map((item) => item.day);
  const dateOf = {};
  calendar.forEach((item) => {
    dateOf[item.day] = item.date;
  });
  const table = schedule || {};

  (people || []).forEach((person) => {
    const row = table[person.id] || {};
    const maxConsecutive = maxConsecutiveOf(settings, person);
    const weeklyMax = weeklyMaxOf(settings, person);
    const blockError = expatBlockError(person, row, coverage, calendar);
    if (blockError) errors.push(blockError);
    const worked = days.filter((day) => row[String(day)]);
    if (worked.length !== perPerson) {
      errors.push(`${person.name}: ${worked.length} شفت بدل ${perPerson}`);
    }
    if (!person.allow_extra_shifts) {
      const maxPerCode = maxPerCodeOf(settings);
      codes.forEach((code) => {
        const count = worked.filter((day) => row[String(day)] === code.key).length;
        if (count > maxPerCode) {
          errors.push(
            `${person.name}: ${count} شفت ${code.key} — الحد ${maxPerCode} (اسمح له بالزيادة من صفحة الأشخاص)`
          );
        }
      });
    }
    const leaves = Array.isArray(person.leave_dates) ? person.leave_dates : [];
    worked.forEach((day) => {
      if (leaves.includes(dateOf[day])) {
        errors.push(`${person.name}: شفت يوم ${day} وهو في إجازة/لا يستطيع`);
      }
    });
    let run = 0;
    days.forEach((day) => {
      if (row[String(day)]) {
        run += 1;
        if (run === maxConsecutive + 1) {
          errors.push(`${person.name}: أكثر من ${maxConsecutive} أيام متتالية عند يوم ${day}`);
        }
      } else {
        run = 0;
      }
    });
    const weekCount: Record<number, number> = {};
    // في وضع التوزيع الحر بنسمح بيوم رابع في الأسبوع بدل 3 عشان الكل ياخد شفتاته كاملة.
    const weeklyLimit = weeklyMax >= Number.MAX_SAFE_INTEGER ? weeklyMax : WEEKLY_MAX_DAYS + 1;
    worked.forEach((day) => {
      const index = weekOf[day];
      weekCount[index] = (weekCount[index] || 0) + 1;
      if (weekCount[index] === weeklyLimit + 1) {
        errors.push(`${person.name}: أكثر من ${weeklyLimit} أيام عمل في الأسبوع عند يوم ${day}`);
      }
    });
    for (let i = 0; i < days.length - 1; i += 1) {
      const current = row[String(days[i])];
      const next = row[String(days[i + 1])];
      if (!current || !next) continue;
      const currentMeta = meta[current];
      const nextMeta = meta[next];
      if (!currentMeta || currentMeta.shift_type !== 'night') continue;
      // نايت ورا نايت مسموح للكل. الممنوع بس صباحي في اليوم اللي بعد النايت.
      if (restAfterNight && nextMeta && nextMeta.shift_type === 'day') {
        errors.push(
          `${person.name}: ممنوع ${current} يوم ${days[i]} وبعدها ${next} يوم ${days[i + 1]} — راحة بعد النايت`
        );
      }
    }
  });

  days.forEach((day) => {
    const need = (coverage && coverage[String(day)]) || {};
    const have = emptyCounts(codes);
    (people || []).forEach((person) => {
      const code = (table[person.id] || {})[String(day)];
      if (code && have[code] !== undefined) have[code] += 1;
    });
    codes.forEach((code) => {
      const target = Number(need[code.key]) || 0;
      if (have[code.key] !== target) {
        errors.push(`يوم ${day}: ${code.key} ${have[code.key]} بدل ${target}`);
      }
      if (have[code.key] === 1) {
        errors.push(`يوم ${day}: ${code.key} واحد بس — أقل شئ ${DAY_MIN_PER_CODE} في اليوم`);
      }
    });
    const dayPeople = codes.reduce((sum, code) => sum + have[code.key], 0);
    if (dayPeople > DAY_HARD_MAX_PEOPLE) {
      errors.push(`يوم ${day}: ${dayPeople} أشخاص — الحد الأقصى ${DAY_HARD_MAX_PEOPLE} في اليوم`);
    }
  });

  return errors;
}

// الرضا الحقيقي: كل رغبة كتبها الشخص = بند واحد، ونسبته = البنود المتحققة ÷ كل بنوده.
// بيحسب الإجازات المحفوظة، الأيام المفضلة، الأيام المتجنبة، والشفت المفضل لكل شفت.
const KIND_LABEL: Record<string, string> = {
  leave: 'إجازة',
  prefer: 'يفضّل',
  avoid: 'يتجنب',
};

export function wishStats(person: any, row: any, calendar: any[]) {
  const table = row || {};
  const worked = (calendar || []).filter((item) => table[String(item.day)]);
  const workedDates = new Set(worked.map((item) => item.date));
  const wishes = personWishes(person, calendar || []);
  const items: any[] = [];
  const seen = new Set<string>();

  (['leave', 'prefer', 'avoid'] as const).forEach((kind) => {
    const list = kind === 'leave' ? wishes.leave_dates : kind === 'prefer' ? wishes.prefer_dates : wishes.avoid_dates;
    const fromText = kind === 'leave' ? wishes.text_leave : kind === 'prefer' ? wishes.text_prefer : wishes.text_avoid;
    list.forEach((date: string) => {
      const key = `${kind}:${date}`;
      if (!date || seen.has(key)) return;
      seen.add(key);
      const source = fromText.includes(date) ? 'text' : 'list';
      items.push({
        kind,
        date,
        source,
        weight: source === 'text' ? TEXT_WEIGHT : 1,
        label: `${source === 'text' ? 'من الكلام: ' : ''}${KIND_LABEL[kind]} ${date}`,
        met: kind === 'prefer' ? workedDates.has(date) : !workedDates.has(date),
      });
    });
  });

  if (wishes.preferred_shift) {
    const source = person && person.preferred_shift ? 'list' : 'text';
    worked.forEach((item) =>
      items.push({
        kind: 'shift',
        source,
        weight: source === 'text' ? TEXT_WEIGHT : 1,
        label: `${source === 'text' ? 'من الكلام: ' : ''}شفت يوم ${item.day} (${table[String(item.day)]})`,
        met: table[String(item.day)] === wishes.preferred_shift,
      })
    );
  }

  // رغبات محددة باليوم والنوع مع بعض: «يوم 5 نايت» أو L5.
  const shiftDays = wishes.shift_days || {};
  Object.keys(shiftDays).forEach((date) => {
    const item = (calendar || []).find((entry) => entry.date === date);
    if (!item) return;
    const code = shiftDays[date];
    items.push({
      kind: 'shift_day',
      date,
      source: 'text',
      weight: TEXT_WEIGHT,
      label: `من الكلام: يوم ${item.day} ${code} (${table[String(item.day)] || 'راحة'})`,
      met: table[String(item.day)] === code,
    });
  });

  const met = items.filter((item) => item.met).length;
  const total = items.length;
  const score = items.filter((item) => item.met).reduce((sum, item) => sum + item.weight, 0);
  const max = items.reduce((sum, item) => sum + item.weight, 0);
  const percent = !worked.length ? 0 : max ? Math.round((score / max) * 100) : 100;
  // ترتيب صريح: رغبات الكلام قبل رغبات الأيام/الشفتات.
  const textMet = items.filter((item) => item.source === 'text' && item.met).length;
  return { items, met, total, score, max, percent, priority: textMet * 1000 + (met - textMet) };
}

export function satisfactionMap({ schedule, people, calendar }: any) {
  const table = schedule || {};
  const map: Record<string, number> = {};
  (people || []).forEach((person: any) => {
    const stats = wishStats(person, table[person.id], calendar || []);
    if (stats.total) map[person.id] = stats.percent;
  });
  return map;
}

export function overallSatisfaction(map) {
  const values = Object.values(map || {});
  if (!values.length) return 0;
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}

// درجة العدالة: المتوسط مع أقل رضا، عشان مفيش حد يفضل واطي خالص والناس التانية عالية.
export function fairnessScore(map) {
  const values = Object.values(map || {})
    .map(Number)
    .filter((value) => !Number.isNaN(value));
  if (!values.length) return 0;
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  const min = Math.min(...values);
  // حد أدنى مقبول: أي شخص تحت 50% بيخصم من درجة الجدول كله.
  const below = values.filter((value) => value < 50).length;
  return Math.round(avg * 0.6 + min * 0.4) - below * 6;
}

// بناء جدول مبدئي بالكود (بدون AI) يلتزم بالقيود الصارمة قدر الإمكان،
// ويُستخدم كخطة بديلة لو اقتراح الـAI طلع ناقص أو فيه أخطاء.
export function buildSchedule({ people, coverage, settings, calendar }) {
  const codes = codesOf(settings);
  const meta = {};
  codes.forEach((code) => {
    meta[code.key] = code;
  });
  const perPerson = Number((settings && settings.shifts_per_person) || 0);
  const maxConsecutive = maxConsecutiveOf(settings);
  const restAfterNight = !(settings && settings.rest_after_night === false);
  const table = {};
  const counts = {};
  (people || []).forEach((person) => {
    table[person.id] = {};
    counts[person.id] = 0;
  });
  const dateOf = {};
  calendar.forEach((item) => {
    dateOf[item.day] = item.date;
  });

  const slots = [];
  calendar.forEach((item) => {
    codes.forEach((code) => {
      const need = Number(((coverage || {})[String(item.day)] || {})[code.key]) || 0;
      for (let index = 0; index < need; index += 1) {
        slots.push({ day: item.day, date: item.date, code: code.key });
      }
    });
  });
  slots.sort((a, b) => a.day - b.day);

  const works = (person, day) => Boolean(table[person.id][String(day)]);
  const onLeave = (person, day) => (person.leave_dates || []).includes(dateOf[day]);

  const consecutiveOk = (person, day, code) => {
    let run = 0;
    let best = 0;
    calendar.forEach((item) => {
      const value = item.day === day ? code : table[person.id][String(item.day)];
      if (value) {
        run += 1;
        if (run > best) best = run;
      } else {
        run = 0;
      }
    });
    return best <= maxConsecutive;
  };

  const nightOk = (person, day, code) => {
    const isNight = meta[code] && meta[code].shift_type === 'night';
    const previous = table[person.id][String(day - 1)];
    const next = table[person.id][String(day + 1)];
    const previousMeta = previous ? meta[previous] : null;
    if (previousMeta && previousMeta.shift_type === 'night' && !isNight && restAfterNight) return false;
    const nextMeta = next ? meta[next] : null;
    if (isNight && nextMeta && restAfterNight && nextMeta.shift_type === 'day') return false;
    return true;
  };

  const score = (person, slot) => {
    let value = counts[person.id] * 10;
    if ((person.prefer_dates || []).includes(slot.date)) value -= 8;
    if ((person.avoid_dates || []).includes(slot.date)) value += 8;
    if (person.preferred_shift && person.preferred_shift === slot.code) value -= 6;
    if (person.priority === 'high') value -= 2;
    value += (Number(person.prev_satisfaction) || 0) / 25;
    if (works(person, slot.day - 1)) value += 4;
    if (works(person, slot.day + 1)) value += 4;
    return value;
  };

  slots.forEach((slot) => {
    const candidates = (people || []).filter(
      (person) =>
        counts[person.id] < perPerson &&
        !works(person, slot.day) &&
        !onLeave(person, slot.day) &&
        capOk(person, { ...table[person.id], [String(slot.day)]: slot.code }, codes, maxPerCodeOf(settings)) &&
        consecutiveOk(person, slot.day, slot.code) &&
        nightOk(person, slot.day, slot.code)
    );
    if (!candidates.length) return;
    candidates.sort((a, b) => score(a, slot) - score(b, slot));
    const chosen = candidates[0];
    table[chosen.id][String(slot.day)] = slot.code;
    counts[chosen.id] += 1;
  });

  return table;
}

// إصلاح محلي بدون AI: توزيع الأعداد الناقصة/الزائدة وتصحيح تغطية الأيام
// مع الحفاظ على القيود الصارمة (الإجازات، المتتالي، ما بعد النايت).
export function repairRoster({ schedule, people, coverage, settings, calendar }) {
  const codes = codesOf(settings);
  const meta = {};
  codes.forEach((code) => {
    meta[code.key] = code;
  });
  const perPerson = Number((settings && settings.shifts_per_person) || 0);
  const weekOf = weekIndexOf(calendar);
  const restAfterNight = !(settings && settings.rest_after_night === false);
  const days = calendar.map((item) => item.day);
  const dateOf = {};
  calendar.forEach((item) => {
    dateOf[item.day] = item.date;
  });
  const work = JSON.parse(JSON.stringify(schedule || {}));
  (people || []).forEach((person) => {
    if (!work[person.id]) work[person.id] = {};
  });

  const countOf = (id) => days.filter((day) => work[id][String(day)]).length;

  // سحب شفت من شخص مغترب ممنوع لو هيفتح فاضي في وسط بلوكه.
  const canDrop = (person, day) => {
    if (!isExpat(person)) return true;
    const row = { ...work[person.id] };
    delete row[String(day)];
    return !expatBlockError(person, row, coverage, calendar);
  };

  const allowed = (person, day, code) => {
    if ((person.leave_dates || []).includes(dateOf[day])) return false;
    if (expatBlockError(person, { ...work[person.id], [String(day)]: code }, coverage, calendar)) {
      return false;
    }
    const previous = work[person.id][String(day - 1)];
    const next = work[person.id][String(day + 1)];
    const isNight = Boolean(meta[code] && meta[code].shift_type === 'night');
    const previousMeta = previous ? meta[previous] : null;
    if (previousMeta && previousMeta.shift_type === 'night' && !isNight && restAfterNight) return false;
    const nextMeta = next ? meta[next] : null;
    if (isNight && nextMeta && restAfterNight && nextMeta.shift_type === 'day') return false;
    let run = 0;
    let best = 0;
    let weeklyOkRow = true;
    const weekCount: Record<number, number> = {};
    days.forEach((item) => {
      const value = item === day ? code : work[person.id][String(item)];
      if (value) {
        run += 1;
        if (run > best) best = run;
        const index = weekOf[item];
        weekCount[index] = (weekCount[index] || 0) + 1;
        if (weekCount[index] > weeklyMaxOf(settings, person)) weeklyOkRow = false;
      } else {
        run = 0;
      }
    });
    if (!weeklyOkRow) return false;
    if (!capOk(person, { ...work[person.id], [String(day)]: code }, codes, maxPerCodeOf(settings))) {
      return false;
    }
    return best <= maxConsecutiveOf(settings, person);
  };

  // 1) موازنة عدد الشفتات لكل شخص
  for (let pass = 0; pass < 60; pass += 1) {
    let changed = false;
    (people || []).forEach((person) => {
      if (countOf(person.id) <= perPerson) return;
      for (const day of days) {
        const code = work[person.id][String(day)];
        if (!code || !canDrop(person, day)) continue;
        const receiver = (people || []).find(
          (other) =>
            other.id !== person.id &&
            countOf(other.id) < perPerson &&
            !work[other.id][String(day)] &&
            allowed(other, day, code)
        );
        if (receiver) {
          work[receiver.id][String(day)] = code;
          delete work[person.id][String(day)];
          changed = true;
          return;
        }
      }
    });
    (people || []).forEach((person) => {
      if (countOf(person.id) >= perPerson) return;
      for (const other of people || []) {
        if (other.id === person.id || countOf(other.id) <= perPerson) continue;
        for (const day of days) {
          const code = work[other.id][String(day)];
          if (!code || work[person.id][String(day)]) continue;
          if (!canDrop(other, day)) continue;
          if (!allowed(person, day, code)) continue;
          work[person.id][String(day)] = code;
          delete work[other.id][String(day)];
          changed = true;
          return;
        }
      }
    });
    if (!changed) break;
  }

  // 2) تصحيح تغطية كل يوم بتبديل نوع الشفت لنفس الشخص
  for (let pass = 0; pass < 60; pass += 1) {
    let changed = false;
    days.forEach((day) => {
      const need = (coverage && coverage[String(day)]) || {};
      const have = emptyCounts(codes);
      (people || []).forEach((person) => {
        const code = work[person.id][String(day)];
        if (code && have[code] !== undefined) have[code] += 1;
      });
      codes.forEach((code) => {
        const target = Number(need[code.key]) || 0;
        while (have[code.key] > target) {
          const deficit = codes.find(
            (item) => have[item.key] < (Number(need[item.key]) || 0)
          );
          if (!deficit) break;
          const holder = (people || []).find(
            (person) =>
              work[person.id][String(day)] === code.key && allowed(person, day, deficit.key)
          );
          if (!holder) break;
          work[holder.id][String(day)] = deficit.key;
          have[code.key] -= 1;
          have[deficit.key] += 1;
          changed = true;
        }
      });
    });
    if (!changed) break;
  }

  return work;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rosterContext({ people, settings, calendar, coverage }: any) {
  const codes = codesOf(settings);
  const meta: Record<string, any> = {};
  codes.forEach((code) => {
    meta[code.key] = code;
  });
  return {
    codes,
    meta,
    perPerson: Number((settings && settings.shifts_per_person) || 0),
    maxPerCode: maxPerCodeOf(settings),
    maxConsecutive: maxConsecutiveOf(settings),
    weeklyMax: weeklyMaxOf(settings),
    weekOf: weekIndexOf(calendar || []),
    restAfterNight: !(settings && settings.rest_after_night === false),
    days: (calendar || []).map((item: any) => item.day),
    dateOf: (calendar || []).reduce((acc: any, item: any) => {
      acc[item.day] = item.date;
      return acc;
    }, {}),
    settings,
    calendar,
    coverage,
  };
}

// فحص صف شخص كامل ضد القيود الصارمة (إجازة، متتالي، ما بعد النايت).
function rowValid(row: any, person: any, ctx: any, relax = false) {
  const { meta, days, dateOf, restAfterNight, weekOf } = ctx;
  const maxConsecutive = maxConsecutiveOf(ctx.settings, person);
  // relax: بنسمح بيوم رابع في الأسبوع بدل 3 — بس لما ده يكون الطريقة الوحيدة
  // إن الشخص ياخد شفتاته كاملة (ممنوع حد يخلص 11 بدل 12).
  const base = weeklyMaxOf(ctx.settings, person);
  const weeklyMax = relax && base < Number.MAX_SAFE_INTEGER ? WEEKLY_MAX_DAYS + 1 : base;
  if (!capOk(person, row, ctx.codes, ctx.maxPerCode)) return false;
  // اللي كاتب توزيع أنواعه بأرقام (6 لونج و6 نايت) ممنوع أي نوع يعدي اللي طلبه.
  const split = (person && person.shift_counts) || {};
  const splitKeys = Object.keys(split).filter((key) => Number(split[key]) > 0);
  if (splitKeys.length >= 2) {
    for (const key of splitKeys) {
      const count = days.reduce((sum: number, day: number) => (row[String(day)] === key ? sum + 1 : sum), 0);
      if (count > Number(split[key])) return false;
    }
  }
  if (expatBlockError(person, row, ctx.coverage, ctx.calendar)) return false;
  const leaves = Array.isArray(person.leave_dates) ? person.leave_dates : [];
  const weekCount: Record<number, number> = {};
  let run = 0;
  for (const day of days) {
    const code = row[String(day)];
    if (!code) {
      run = 0;
      continue;
    }
    if (leaves.includes(dateOf[day])) return false;
    run += 1;
    if (run > maxConsecutive) return false;
    const index = weekOf[day];
    weekCount[index] = (weekCount[index] || 0) + 1;
    if (weekCount[index] > weeklyMax) return false;
  }
  for (let i = 0; i < days.length - 1; i += 1) {
    const current = row[String(days[i])];
    const next = row[String(days[i + 1])];
    if (!current || !next) continue;
    const currentMeta = meta[current];
    const nextMeta = meta[next];
    if (!currentMeta || currentMeta.shift_type !== 'night') continue;
    // نايت ورا نايت مسموح للكل — الممنوع بس صباحي بعد النايت.
    if (restAfterNight && nextMeta && nextMeta.shift_type === 'day') return false;
  }
  return true;
}

function greedyBuild({ people, coverage, settings, calendar, ctx, rand, reverse }: any) {
  const { codes, days, dateOf, perPerson } = ctx;
  const work: Record<string, any> = {};
  const counts: Record<string, number> = {};
  people.forEach((person: any) => {
    work[person.id] = {};
    counts[person.id] = 0;
  });

  const remaining = (person: any) => perPerson - counts[person.id];
  // المساحة المتبقية للشخص في الأيام اللي لسه بتتوزع، مع احتساب حد الأيام في الأسبوع.
  const room = (person: any, restDays: number[]) => {
    const leaves = Array.isArray(person.leave_dates) ? person.leave_dates : [];
    const usedWeek: Record<number, number> = {};
    const freeWeek: Record<number, number> = {};
    days.forEach((day: number) => {
      if (!work[person.id][String(day)]) return;
      const index = ctx.weekOf[day];
      usedWeek[index] = (usedWeek[index] || 0) + 1;
    });
    restDays.forEach((day: number) => {
      if (leaves.includes(dateOf[day])) return;
      const index = ctx.weekOf[day];
      freeWeek[index] = (freeWeek[index] || 0) + 1;
    });
    let total = 0;
    const weeklyCap = weeklyMaxOf(settings, person);
    Object.keys(freeWeek).forEach((key) => {
      const index = Number(key);
      const cap = Math.max(0, weeklyCap - (usedWeek[index] || 0));
      total += Math.min(freeWeek[index], cap);
    });
    return total;
  };
  // رغبات الكلام وزنها أعلى من رغبات القوائم (القواعد بتفضل فوق الكل لأنها في rowValid).
  const wishCache: Record<string, any> = {};
  const wishesOf = (person: any) => {
    if (!wishCache[person.id]) wishCache[person.id] = personWishes(person, calendar);
    return wishCache[person.id];
  };
  const wishValue = (person: any, day: number, code: string) => {
    const date = dateOf[day];
    const wishes = wishesOf(person);
    let value = 0;
    if (wishes.text_leave.includes(date)) value += 170;
    else if (wishes.leave_dates.includes(date)) value += 90;
    if (wishes.text_avoid.includes(date)) value += 46;
    else if (wishes.avoid_dates.includes(date)) value += 16;
    if (wishes.text_prefer.includes(date)) value -= 32;
    else if (wishes.prefer_dates.includes(date)) value -= 14;
    if (wishes.preferred_shift && wishes.preferred_shift === code) {
      value -= wishes.text_shift ? 24 : 9;
    }
    if (person.priority === 'high') value -= 4;
    value += (Number(person.prev_satisfaction) || 0) / 25;
    const neighbor = work[person.id][String(day - 1)] || work[person.id][String(day + 1)];
    // المغترب أيامه ورا بعض: اليوم اللي جنب شفت موجود مطلوب مش مرفوض.
    if (neighbor) value += isExpat(person) ? -30 : 5;
    return value;
  };

  // المغترب: بنحجزله بلوك متصل من الأول قبل أي حد تاني (أيام الإجازة مش بتقطع البلوك).
  people
    .filter((person: any) => isExpat(person))
    .forEach((person: any) => {
      const available = expatAvailableDays(person, coverage, calendar);
      const size = Math.min(ctx.perPerson, available.length);
      if (!size) return;
      // لو كاتب أرقام لكل نوع (6 لونج و6 نايت) بنمشي عليها بالحرف.
      const plan = expatBlockPlan({ person, size, codes, maxPerCode: ctx.maxPerCode });
      let best: any = null;
      for (let start = 0; start + size <= available.length; start += 1) {
        const picks: any[] = [];
        let score = 0;
        let ok = true;
        available.slice(start, start + size).forEach((day: number, index: number) => {
          const need = (coverage || {})[String(day)] || {};
          const active = codes.filter((item: any) => (Number(need[item.key]) || 0) > 0);
          // جوه بلوك المغترب ممنوع نايت إلا في آخر يوم، وإلا اليوم اللي بعده يبقى راحة والبلوك يتقطع.
          const wanted = wishesOf(person).preferred_shift;
          const preferred = wanted ? active.find((item: any) => item.key === wanted) : null;
          const others = active.filter((item: any) => !preferred || item.key !== preferred.key);
          const needSplit = Boolean(preferred && size > ctx.maxPerCode && others.length);
          const dayOnly = index < size - 1 ? active.filter((item: any) => item.shift_type !== 'night') : active;
          const planned = plan[index] ? active.find((item: any) => item.key === plan[index]) : null;
          const pool = planned
            ? [planned]
            : preferred
              ? needSplit && index === 0
                ? others
                : [preferred]
              : dayOnly.length
                ? dayOnly
                : active;
          const code = pool
            .sort(
              (a: any, b: any) => wishValue(person, day, a.key) - wishValue(person, day, b.key)
            )[0];
          if (!code) {
            ok = false;
            return;
          }
          score += wishValue(person, day, code.key);
          picks.push({ day, code: code.key });
        });
        if (ok && (!best || score < best.score)) best = { score, picks };
      }
      if (!best) return;
      best.picks.forEach((pick: any) => {
        if (work[person.id][String(pick.day)]) return;
        if (!rowValid({ ...work[person.id], [String(pick.day)]: pick.code }, person, ctx)) return;
        work[person.id][String(pick.day)] = pick.code;
        counts[person.id] += 1;
      });
    });

  const order: number[] = reverse ? [...days].reverse() : [...days];
  order.forEach((day: number, position: number) => {
    const restDays = order.slice(position + 1);
    const need = (coverage || {})[String(day)] || {};
    codes.forEach((code: any) => {
      const count = Number(need[code.key]) || 0;
      const taken = people.filter(
        (person: any) => work[person.id][String(day)] === code.key
      ).length;
      for (let index = taken; index < count; index += 1) {
        const candidates: any[] = [];
        people.forEach((person: any) => {
          if (remaining(person) <= 0) return;
          if (work[person.id][String(day)]) return;
          if (!rowValid({ ...work[person.id], [String(day)]: code.key }, person, ctx)) return;
          const urgent = room(person, restDays) <= remaining(person) ? -1000 : 0;
          const value = -remaining(person) * 9 + wishValue(person, day, code.key) + urgent + rand() * 2;
          candidates.push({ person, value });
        });
        if (!candidates.length) return;
        candidates.sort((a, b) => a.value - b.value);
        const chosen = candidates[0].person;
        work[chosen.id][String(day)] = code.key;
        counts[chosen.id] += 1;
      }
    });
  });

  return work;
}

// بناء موجّه بالرغبات: كل شخص ياخد الأول الشفتات اللي طلبها بالذات (L5 / «يوم 5 نايت»)،
// وبعدها أيامه المفضلة، وبعدها يكمّل باقي شفتاته على أقل الأيام ضررًا — من غير كسر أي قاعدة.
function wishBuildOnce({ people, settings, calendar, coverage, jitter }: any) {
  const ctx = rosterContext({ people, settings, calendar, coverage });
  const { codes, days, dateOf, perPerson } = ctx;
  const codeKeys = codes.map((code: any) => code.key);
  const work: Record<string, any> = {};
  const counts: Record<string, number> = {};
  (people || []).forEach((person: any) => {
    work[person.id] = {};
    counts[person.id] = 0;
  });
  const dayOfDate: Record<string, number> = {};
  (calendar || []).forEach((item: any) => {
    dayOfDate[item.date] = item.day;
  });
  const closed = new Set(
    (calendar || [])
      .filter((item: any) => dayPlan(item.date, item.weekday, settings).effect === 'none')
      .map((item: any) => item.day)
  );
  const wishCache: Record<string, any> = {};
  const wishesOf = (person: any) => {
    if (!wishCache[person.id]) wishCache[person.id] = personWishes(person, calendar);
    return wishCache[person.id];
  };

  // كل شفت لازم ياخد مكانه في تغطية اليوم: 2 لكل نوع كأقل و5 أشخاص كأقصى.
  const used: Record<string, Record<string, number>> = {};
  const freeCaps = aiFree(settings);
  const dayUsed = (day: number) =>
    Object.values(used[String(day)] || {}).reduce(
      (sum: number, value: any) => sum + (Number(value) || 0),
      0
    );
  const slotFree = (day: number, code: string) => {
    const need = (coverage || {})[String(day)] || {};
    const limit = Number(need[code]) || 0;
    const taken = (used[String(day)] || {})[code] || 0;
    if (taken < limit) return true;
    // وضع التوزيع الحر: لو اليوم مليان والنوع ده مطلوب، بنسمح بمكان زيادة
    // (لحد 6 أشخاص في اليوم) بدل ما نفوّت رغبة حد — بشرط ما نعملش نوع لوحده في اليوم.
    if (!freeCaps) return false;
    if (dayUsed(day) >= DAY_HARD_MAX_PEOPLE) return false;
    const row = used[String(day)] || {};
    const lonely = Object.keys(row).some(
      (key) => key !== code && row[key] > 0 && row[key] < DAY_MIN_PER_CODE
    );
    return !lonely;
  };
  const take = (day: number, code: string) => {
    if (!used[String(day)]) used[String(day)] = {};
    used[String(day)][code] = ((used[String(day)] || {})[code] || 0) + 1;
  };

  const place = (person: any, day: number, code: string) => {
    if (!code || !codeKeys.includes(code)) return false;
    if (!day || closed.has(day)) return false;
    if (work[person.id][String(day)]) return false;
    if (counts[person.id] >= perPerson) return false;
    if (!slotFree(day, code)) return false;
    if (!rowValid({ ...work[person.id], [String(day)]: code }, person, ctx)) return false;
    work[person.id][String(day)] = code;
    counts[person.id] += 1;
    take(day, code);
    return true;
  };
  // أفضل نوع مسموح للشخص في اليوم: المفضل الأول، وبعده أي نوع يقدر عليه.
  const codeFor = (person: any, day: number) => {
    const wishes = wishesOf(person);
    const order =
      wishes.preferred_shift && codeKeys.includes(wishes.preferred_shift)
        ? [wishes.preferred_shift, ...codeKeys.filter((key: string) => key !== wishes.preferred_shift)]
        : codeKeys;
    return (
      order.find((code: string) =>
        rowValid({ ...work[person.id], [String(day)]: code }, person, ctx)
      ) || ''
    );
  };

  // المغترب الأول: بلوك متصل بالكامل قبل أي حد تاني — طوله شفتاته كلها،
  // وجواه نايت ممنوع إلا في آخر يوم (بعد النايت لازم راحة، والراحة بتقطع البلوك).
  (people || [])
    .filter((person: any) => isExpat(person))
    .forEach((person: any) => {
      const available = expatAvailableDays(person, coverage, calendar);
      const size = Math.min(perPerson, available.length);
      if (!size) return;
      // لو المغترب طالب نوع معين (زي النايت) بلوكه كله يبقى من النوع ده،
      // بس ممنوع 12 من نفس النوع: أول يوم في البلوك بيبقى نوع تاني.
      const wanted = wishesOf(person).preferred_shift || '';
      const wantedMeta = codes.find((code: any) => code.key === wanted);
      const dayCodes = codes.filter((code: any) => code.shift_type !== 'night');
      const blockCodes = wantedMeta ? [wantedMeta] : dayCodes.length ? dayCodes : codes;
      const others = codes.filter((code: any) => !wantedMeta || code.key !== wantedMeta.key);
      const needSplit = Boolean(wantedMeta && size > ctx.maxPerCode && others.length);
      // لو كاتب أرقام لكل نوع (6 لونج و6 نايت) بنمشي عليها بالحرف.
      const plan = expatBlockPlan({ person, size, codes, maxPerCode: ctx.maxPerCode });
      const score = (day: number, code: string) => {
        const wishes = wishesOf(person);
        const date = dateOf[day];
        let value = 0;
        if (wishes.text_leave.includes(date)) value += 170;
        else if (wishes.leave_dates.includes(date)) value += 90;
        if (wishes.text_avoid.includes(date)) value += 46;
        else if (wishes.avoid_dates.includes(date)) value += 16;
        if (wishes.text_prefer.includes(date)) value -= 32;
        else if (wishes.prefer_dates.includes(date)) value -= 14;
        if ((wishes.shift_days || {})[date] === code) value -= 40;
        else if (wishes.preferred_shift === code) value -= 12;
        return value;
      };
      let best: any = null;
      for (let start = 0; start + size <= available.length; start += 1) {
        const blockDays = available.slice(start, start + size);
        const picks: any[] = [];
        let total = 0;
        let ok = true;
        blockDays.forEach((day: number, index: number) => {
          const fallback =
            needSplit && index === 0
              ? others
              : wantedMeta
                ? blockCodes
                : index === size - 1
                  ? codes
                  : blockCodes;
          const planned = plan[index] ? codes.find((code: any) => code.key === plan[index]) : null;
          const options = planned ? [planned] : fallback;
          const code = options.reduce(
            (bestCode: any, item: any) =>
              score(day, item.key) < score(day, bestCode.key) ? item : bestCode,
            options[0]
          );
          if (!code || !slotFree(day, code.key)) ok = false;
          total += score(day, code ? code.key : '');
          picks.push({ day, code: code ? code.key : '' });
        });
        if (ok && (!best || total < best.total)) best = { total, picks };
      }
      if (!best) return;
      best.picks.forEach((pick: any) => {
        if (!pick.code) return;
        if (counts[person.id] >= perPerson) return;
        if (work[person.id][String(pick.day)]) return;
        if (!slotFree(pick.day, pick.code)) return;
        if (!rowValid({ ...work[person.id], [String(pick.day)]: pick.code }, person, ctx)) return;
        work[person.id][String(pick.day)] = pick.code;
        counts[person.id] += 1;
        take(pick.day, pick.code);
      });
    });

  // الترتيب بالعدل: أصحاب الرغبات الأول (وخصوصًا اللي رغباته قليلة لأن أي رغبة تفوت
  // بتنزّل نسبته بسرعة)، وبعدهم الأولوية العالية وأقل رضا الشهر اللي فات،
  // واللي مش كاتب رغبات بياخد اللي يتبقى عشان ميزاحمش حد على يوم طلبه.
  const wishCount = (person: any) => {
    const wishes = wishesOf(person);
    return (
      (wishes.leave_dates || []).length +
      (wishes.prefer_dates || []).length +
      (wishes.avoid_dates || []).length +
      Object.keys(wishes.shift_days || {}).length +
      (wishes.preferred_shift ? 1 : 0)
    );
  };
  // ترتيب عشوائي بسيط لكل محاولة: عشان اللي بياخد رغبة النهارده يختلف من محاولة لمحاولة،
  // وبعدين نختار المحاولة اللي كل الناس فيها فوق 50%.
  const noise: Record<string, number> = {};
  (people || []).forEach((person: any) => {
    noise[person.id] = jitter ? jitter() : 0;
  });
  const order = [...(people || [])]
    .filter((person: any) => !isExpat(person))
    .sort((a: any, b: any) => {
      const countA = wishCount(a);
      const countB = wishCount(b);
      const hasA = countA > 0 ? 0 : 1;
      const hasB = countB > 0 ? 0 : 1;
      if (hasA !== hasB) return hasA - hasB;
      if (countA !== countB) return countA - countB;
      const priority = Number(b.priority === 'high') - Number(a.priority === 'high');
      if (priority) return priority;
      return (noise[a.id] || 0) - (noise[b.id] || 0);
    });

  // 1) الرغبات الصريحة بالعدل: لفة لفة — كل شخص بياخد رغبته الأولى، وبعدها التانية...
  // واللي متحقق له أقل بيبدأ الأول، عشان محدش ياخد كل رغباته ويسيب الباقي من غير حاجة.
  const explicitOf = (person: any) => Object.keys(wishesOf(person).shift_days || {}).sort();
  const metCount: Record<string, number> = {};
  order.forEach((person: any) => {
    metCount[person.id] = 0;
  });
  const rounds = order.reduce(
    (max: number, person: any) => Math.max(max, explicitOf(person).length),
    0
  );
  for (let round = 0; round < rounds; round += 1) {
    order
      .filter((person: any) => explicitOf(person)[round] !== undefined)
      .sort(
        (a: any, b: any) =>
          metCount[a.id] - metCount[b.id] || (noise[a.id] || 0) - (noise[b.id] || 0)
      )
      .forEach((person: any) => {
        const date = explicitOf(person)[round];
        const day = dayOfDate[date];
        if (!day) return;
        if (place(person, day, wishesOf(person).shift_days[date])) metCount[person.id] += 1;
      });
  }

  order.forEach((person: any) => {
    const wishes = wishesOf(person);
    const dayWish = wishes.shift_days || {};
    const preferDates = wishes.prefer_dates || [];
    const avoidDates = wishes.avoid_dates || [];
    const leaveDates = wishes.leave_dates || [];

    // 2) الأيام المفضلة.
    preferDates.forEach((date: string) => {
      const day = dayOfDate[date];
      if (!day || work[person.id][String(day)]) return;
      place(person, day, dayWish[date] || codeFor(person, day));
    });

    // 3) باقي الشفتات: أيام مسموحة، بعيدة عن المتجنب، موزعة على الشهر.
    let guard = 0;
    while (counts[person.id] < perPerson && guard < 300) {
      guard += 1;
      const options: any[] = [];
      days.forEach((day: number) => {
        if (work[person.id][String(day)] || closed.has(day)) return;
        const date = dateOf[day];
        if (leaveDates.includes(date)) return;
        const code = codeFor(person, day);
        if (!code) return;
        let value = avoidDates.includes(date) ? 6 : 0;
        if (preferDates.includes(date)) value -= 4;
        const neighbor = work[person.id][String(day - 1)] || work[person.id][String(day + 1)];
        // المغترب عايز أيامه ورا بعض، والباقي عايزين توزيع من غير تكديس.
        value += isExpat(person) ? (neighbor ? -8 : 0) : neighbor ? 1.5 : 0;
        value += (Number(person.prev_satisfaction) || 0) / 100;
        value += jitter();
        options.push({ day, code, value });
      });
      if (!options.length) break;
      options.sort((a, b) => a.value - b.value);
      // لو أفضل يوم مش متاح (اليوم كامل أو الشفت مش مسموح)، بنجرّب اللي بعده.
      let placed = false;
      for (const option of options.slice(0, 60)) {
        if (place(person, option.day, option.code)) {
          placed = true;
          break;
        }
      }
      if (!placed) break;
    }
  });

  return work;
}

// بنجرّب كذا ترتيب لبناء الرغبات ونختار الأعلى نسبة رضا فعلية (مع صحة الجدول الأول).
export function wishFirstBuild({ people, settings, calendar, coverage, attempts = 10 }: any) {
  let best: any = null;
  let bestErrors = Number.MAX_SAFE_INTEGER;
  let bestScore = -1;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const rand = mulberry32(attempt * 7717 + 31);
    const table = wishBuildOnce({
      people,
      settings,
      calendar,
      coverage,
      jitter: () => rand() * 2.5,
    });
    const own = coverageFromTable({ schedule: table, people, settings, calendar });
    const errors = validateRoster({ schedule: table, people, coverage: own, settings, calendar }).length;
    const score = fairnessScore(satisfactionMap({ schedule: table, people, calendar }));
    if (errors < bestErrors || (errors === bestErrors && score > bestScore)) {
      best = table;
      bestErrors = errors;
      bestScore = score;
    }
  }
  return best || {};
}

// إكمال التغطية: تبادل نوع الشفت بين شخصين في نفس اليوم، ونقل شفت ليوم ناقص.
export function polishRoster({ schedule, people, coverage, settings, calendar }: any) {
  const ctx = rosterContext({ people, settings, calendar, coverage });
  const { codes, days } = ctx;
  const work = JSON.parse(JSON.stringify(schedule || {}));
  (people || []).forEach((person: any) => {
    if (!work[person.id]) work[person.id] = {};
  });
  const dayNeed = (day: number) => (coverage && coverage[String(day)]) || {};
  const dayHave = (day: number) => {
    const have = emptyCounts(codes);
    people.forEach((person: any) => {
      const code = work[person.id][String(day)];
      if (code && have[code] !== undefined) have[code] += 1;
    });
    return have;
  };
  const broken = () =>
    days.filter((day: number) => {
      const need = dayNeed(day);
      const have = dayHave(day);
      return codes.some((code: any) => have[code.key] !== (Number(need[code.key]) || 0));
    });
  const canTake = (person: any, day: number, code: string) =>
    rowValid({ ...work[person.id], [String(day)]: code }, person, ctx);
  const canMove = (person: any, from: number, to: number, code: string) => {
    const row = { ...work[person.id] };
    delete row[String(from)];
    row[String(to)] = code;
    return rowValid(row, person, ctx);
  };

  // المغترب: لو شفتاته أقل من المطلوب، نمد بلوكه من طرفه — يا إما بعجز موجود في اليوم اللي جنبه،
  // يا إما بنقل واحد من ساكنينه ليوم فيه عجز وندخل المغترب مكانه.
  // أيام الإجازة (الجمعة/السبت) مش من أيام العمل، فمش بتقطع البلوك.
  people.forEach((person: any) => {
    if (!isExpat(person)) return;
    const available = expatAvailableDays(person, coverage, calendar);
    for (let guard = 0; guard < 60; guard += 1) {
      const mine = available.filter((day: number) => work[person.id][String(day)]);
      if (!mine.length || mine.length >= ctx.perPerson) break;
      const first = available.indexOf(mine[0]);
      const last = available.indexOf(mine[mine.length - 1]);
      const sides = [available[first - 1], available[last + 1]].filter(
        (day: number) => day !== undefined
      );
      let placed = false;
      for (const day of sides) {
        const need = dayNeed(day);
        const have = dayHave(day);
        const direct = codes.find((item: any) => have[item.key] < (Number(need[item.key]) || 0));
        if (direct && canTake(person, day, direct.key)) {
          work[person.id][String(day)] = direct.key;
          placed = true;
          break;
        }
        const target = days.find((other: number) => {
          if (other === day) return false;
          const otherNeed = dayNeed(other);
          const otherHave = dayHave(other);
          return codes.some((item: any) => otherHave[item.key] < (Number(otherNeed[item.key]) || 0));
        });
        if (!target) continue;
        const targetNeed = dayNeed(target);
        const targetHave = dayHave(target);
        const openCode = codes.find(
          (item: any) => targetHave[item.key] < (Number(targetNeed[item.key]) || 0)
        );
        if (!openCode) continue;
        let pick: any = null;
        for (const other of people) {
          const code = work[other.id][String(day)];
          if (!code || other.id === person.id) continue;
          if (work[other.id][String(target)]) continue;
          const row = { ...work[other.id] };
          delete row[String(day)];
          row[String(target)] = openCode.key;
          if (!rowValid(row, other, ctx)) continue;
          if (!canTake(person, day, code)) continue;
          pick = { other, code };
          break;
        }
        if (!pick) continue;
        delete work[pick.other.id][String(day)];
        work[pick.other.id][String(target)] = openCode.key;
        work[person.id][String(day)] = pick.code;
        placed = true;
        break;
      }
      if (!placed) break;
    }
  });

  for (let pass = 0; pass < 40; pass += 1) {
    const list = broken();
    if (!list.length) break;
    let changed = false;

    list.forEach((day: number) => {
      if (changed) return;
      const need = dayNeed(day);
      const have = dayHave(day);
      const over = codes.find((code: any) => have[code.key] > (Number(need[code.key]) || 0));
      const under = codes.find((code: any) => have[code.key] < (Number(need[code.key]) || 0));
      if (!over || !under) return;
      const holders = people.filter((person: any) => work[person.id][String(day)] === over.key);
      const takers = people.filter((person: any) => work[person.id][String(day)] === under.key);
      for (const holder of holders) {
        const partner = takers.find(
          (person: any) => canTake(holder, day, under.key) && canTake(person, day, over.key)
        );
        if (partner) {
          work[holder.id][String(day)] = under.key;
          work[partner.id][String(day)] = over.key;
          changed = true;
          return;
        }
        if (canTake(holder, day, under.key)) {
          work[holder.id][String(day)] = under.key;
          changed = true;
          return;
        }
      }
    });

    if (!changed) {
      // إكمال الخلايا الفاضية: إسناد مباشر لشخص عنده رصيد، أو نقل شفت حد تاني لصاحب رصيد.
      const countOf = (id: string) => days.filter((day: number) => work[id][String(day)]).length;
      list.forEach((day: number) => {
        if (changed) return;
        const need = dayNeed(day);
        const have = dayHave(day);
        const under = codes.find((code: any) => have[code.key] < (Number(need[code.key]) || 0));
        if (!under) return;
        const free = people.filter(
          (person: any) => !work[person.id][String(day)] && canTake(person, day, under.key)
        );
        const direct = free.find((person: any) => countOf(person.id) < ctx.perPerson);
        if (direct) {
          work[direct.id][String(day)] = under.key;
          changed = true;
          return;
        }
        for (const person of free) {
          const spare = (candidate: any, from: number) => {
            if (candidate.id === person.id) return false;
            if (countOf(candidate.id) >= ctx.perPerson) return false;
            if (work[candidate.id][String(from)]) return false;
            return true;
          };
          const other = days.find((from: number) => {
            if (from === day) return false;
            const code = work[person.id][String(from)];
            if (!code) return false;
            return people.some(
              (candidate: any) =>
                spare(candidate, from) &&
                rowValid({ ...work[candidate.id], [String(from)]: code }, candidate, ctx)
            );
          });
          if (!other) continue;
          const code = work[person.id][String(other)];
          const receiver = people.find(
            (candidate: any) =>
              spare(candidate, other) &&
              rowValid({ ...work[candidate.id], [String(other)]: code }, candidate, ctx)
          );
          if (!receiver) continue;
          delete work[person.id][String(other)];
          work[receiver.id][String(other)] = code;
          work[person.id][String(day)] = under.key;
          changed = true;
          return;
        }
      });
    }

    if (!changed) {
      list.forEach((day: number) => {
        if (changed) return;
        const need = dayNeed(day);
        const have = dayHave(day);
        const under = codes.find((code: any) => have[code.key] < (Number(need[code.key]) || 0));
        if (!under) return;
        const sourceDay = (person: any) =>
          days.find((other: number) => {
            if (other === day) return false;
            const code = work[person.id][String(other)];
            if (!code) return false;
            const otherHave = dayHave(other);
            const otherNeed = dayNeed(other);
            if (otherHave[code] <= (Number(otherNeed[code]) || 0)) return false;
            return canMove(person, other, day, under.key);
          });
        const taker = people.find(
          (person: any) => !work[person.id][String(day)] && Boolean(sourceDay(person))
        );
        if (!taker) return;
        const from = sourceDay(taker);
        if (!from) return;
        delete work[taker.id][String(from)];
        work[taker.id][String(day)] = under.key;
        changed = true;
      });
    }

    if (!changed) break;
  }
  return work;
}

// توازن أنواع الشفتات في اليوم: أي نوع ليه شخص واحد بس في اليوم بياخد تاني
// (بتبديل نوع شفت حد في نفس اليوم، أو نقل شفت من يوم فيه زيادة) — أقل 2 لكل نوع.
export function balanceDayTypes({ schedule, people, coverage, settings, calendar }: any) {
  const ctx = rosterContext({ people, settings, calendar, coverage });
  const { codes, days } = ctx;
  const work = JSON.parse(JSON.stringify(schedule || {}));
  (people || []).forEach((person: any) => {
    if (!work[person.id]) work[person.id] = {};
  });
  const countsOf = (day: number) => {
    const row = emptyCounts(codes);
    (people || []).forEach((person: any) => {
      const code = work[person.id][String(day)];
      if (code && row[code] !== undefined) row[code] += 1;
    });
    return row;
  };
  const valid = (person: any, day: number, code: string) =>
    rowValid({ ...work[person.id], [String(day)]: code }, person, ctx);

  days.forEach((day: number) => {
    codes.forEach((code: any) => {
      if (countsOf(day)[code.key] !== 1) return;
      // 1) بدّل نوع شفت حد في نفس اليوم من النوع الزيادة للنوع الناقص.
      const swap = (people || []).find((person: any) => {
        const current = work[person.id][String(day)];
        if (!current || current === code.key) return false;
        if ((countsOf(day)[current] || 0) <= DAY_MIN_PER_CODE) return false;
        return valid(person, day, code.key);
      });
      if (swap) {
        work[swap.id][String(day)] = code.key;
        return;
      }
      // 2) انقل شفت من يوم تاني فيه زيادة لنفس النوع لليوم الناقص (لو اليوم لسه فيه مكان).
      const dayFull =
        Object.values(countsOf(day)).reduce((sum: number, value: any) => sum + (Number(value) || 0), 0) >=
        DAY_HARD_MAX_PEOPLE;
      for (const person of people || []) {
        if (dayFull) break;
        if (work[person.id][String(day)]) continue;
        const from = days.find(
          (other: number) =>
            other !== day &&
            work[person.id][String(other)] === code.key &&
            (countsOf(other)[code.key] || 0) > DAY_MIN_PER_CODE
        );
        if (!from) continue;
        const row = { ...work[person.id] };
        delete row[String(from)];
        row[String(day)] = code.key;
        if (!rowValid(row, person, ctx)) continue;
        work[person.id] = row;
        return;
      }
      // 3) تبديل بين يومين: واحد ياخد النوع الناقص هنا، والتاني ياخد نوعه في يومه.
      for (const here of people || []) {
        const hereCode = work[here.id][String(day)];
        if (!hereCode || hereCode === code.key) continue;
        if ((countsOf(day)[hereCode] || 0) <= DAY_MIN_PER_CODE) continue;
        for (const there of people || []) {
          if (there.id === here.id) continue;
          const thereDay = days.find(
            (other: number) =>
              other !== day &&
              work[there.id][String(other)] === code.key &&
              (countsOf(other)[code.key] || 0) > DAY_MIN_PER_CODE
          );
          if (!thereDay) continue;
          if (work[there.id][String(day)] || work[here.id][String(thereDay)]) continue;
          const hereRow = { ...work[here.id] };
          delete hereRow[String(day)];
          hereRow[String(thereDay)] = hereCode;
          if (!rowValid(hereRow, here, ctx)) continue;
          const thereRow = { ...work[there.id] };
          delete thereRow[String(thereDay)];
          thereRow[String(day)] = code.key;
          if (!rowValid(thereRow, there, ctx)) continue;
          work[here.id] = hereRow;
          work[there.id] = thereRow;
          return;
        }
      }
    });
  });
  return work;
}

// سد فراغات الأيام: أي يوم شغّال ناقص نوع (أقل من 2) بنكمّله بتبديل نوع حد في نفس اليوم،
// أو بنقل شخص من يوم مزحوم (6 أشخاص) لنفس اليوم — من غير ما نغيّر عدد شفتات حد.
export function fillDayHoles({ schedule, people, coverage, settings, calendar }: any) {
  const ctx = rosterContext({ people, settings, calendar, coverage });
  const { codes, days } = ctx;
  const work = JSON.parse(JSON.stringify(schedule || {}));
  (people || []).forEach((person: any) => {
    if (!work[person.id]) work[person.id] = {};
  });
  const intended = buildCoverage(settings, calendar);
  const countType = (day: number, code: string) =>
    (people || []).reduce(
      (sum: number, person: any) => sum + (work[person.id][String(day)] === code ? 1 : 0),
      0
    );
  const countDay = (day: number) =>
    (people || []).reduce(
      (sum: number, person: any) => sum + (work[person.id][String(day)] ? 1 : 0),
      0
    );
  const valid = (person: any, day: number, code: string) =>
    rowValid({ ...work[person.id], [String(day)]: code }, person, ctx);

  // المغترب: أي يوم فاضي في وسط بلوكه بنسدّه بشفت من طرف البلوك — نفس عدد شفتاته بالظبط.
  (people || [])
    .filter((person: any) => isExpat(person))
    .forEach((person: any) => {
      const available = expatAvailableDays(person, coverage, calendar);
      for (let guard = 0; guard < 40; guard += 1) {
        const mine = available.filter((day: number) => work[person.id][String(day)]);
        if (mine.length < 2) break;
        const first = available.indexOf(mine[0]);
        const last = available.indexOf(mine[mine.length - 1]);
        const gap = available
          .slice(first, last + 1)
          .find((day: number) => !work[person.id][String(day)]);
        if (!gap) break;
        // ناخد الشفت من طرف البلوك اللي فيه زيادة، عشان اليوم ما ينزلش تحت 2.
        const edge = [mine[mine.length - 1], mine[0]].find(
          (day: number) => countType(day, work[person.id][String(day)]) > DAY_MIN_PER_CODE
        );
        if (!edge) break;
        const code = work[person.id][String(edge)];
        const row = { ...work[person.id] };
        delete row[String(edge)];
        row[String(gap)] = code;
        if (!rowValid(row, person, ctx)) break;
        work[person.id] = row;
      }
    });

  days.forEach((day: number) => {
    if (countDay(day) === 0) return;
    codes.forEach((code: any) => {
      const target = Number(((intended || {})[String(day)] || {})[code.key]) || 0;
      if (target <= 0) return;
      const snapshot = JSON.parse(JSON.stringify(work));
      let guard = 0;
      while (countType(day, code.key) < DAY_MIN_PER_CODE && guard < 10) {
        guard += 1;
        // (أ) بدّل نوع شفت حد في نفس اليوم من نوع فيه زيادة.
        const swap = (people || []).find((person: any) => {
          const current = work[person.id][String(day)];
          if (!current || current === code.key) return false;
          if (countType(day, current) - 1 < DAY_MIN_PER_CODE) return false;
          return valid(person, day, code.key);
        });
        if (swap) {
          work[swap.id][String(day)] = code.key;
          continue;
        }
        // (ب) انقل شخص من يوم مزحوم (5 أو 6 أشخاص) لنفس اليوم بالنوع الناقص.
        let moved = false;
        // اليوم لازم يكون فيه مكان (أقصى 6 أشخاص) قبل ما ننقل حد ليه.
        const hasRoom = countDay(day) < DAY_HARD_MAX_PEOPLE;
        for (const person of people || []) {
          if (moved || !hasRoom) break;
          if (work[person.id][String(day)]) continue;
          const from = days.find((other: number) => {
            if (other === day) return false;
            if (countDay(other) < DAY_MAX_PEOPLE) return false;
            const current = work[person.id][String(other)];
            if (!current) return false;
            if (countType(other, current) - 1 < DAY_MIN_PER_CODE) return false;
            // بنفحص الصف بعد النقل نفسه (اليوم القديم بيتشال والجديد بيتحط).
            const movedRow = { ...work[person.id] };
            delete movedRow[String(other)];
            movedRow[String(day)] = code.key;
            return rowValid(movedRow, person, ctx);
          });
          if (!from) continue;
          delete work[person.id][String(from)];
          work[person.id][String(day)] = code.key;
          moved = true;
        }
        if (!moved) break;
      }
      // لو مقدرناش نوصل 2، نرجّع اليوم زي ما كان بدل ما نسيب نوع لوحده.
      if (countType(day, code.key) < DAY_MIN_PER_CODE) {
        Object.keys(snapshot).forEach((id) => {
          work[id] = snapshot[id];
        });
      }
    });
  });
  return work;
}

// إكمال شفتات أي شخص لسه ناقص في وضع التوزيع الحر: نضيفه في يوم مسموح فيه مكان
// (أقل من 6 أشخاص في اليوم، والنوع موجود فيه أصلًا عشان يفضل 2 على الأقل).
export function topUpShifts({ schedule, people, coverage, settings, calendar, relax = false }: any) {
  const ctx = rosterContext({ people, settings, calendar, coverage });
  const { codes, days } = ctx;
  const work = JSON.parse(JSON.stringify(schedule || {}));
  (people || []).forEach((person: any) => {
    if (!work[person.id]) work[person.id] = {};
  });
  const dayTotal = (day: number) =>
    (people || []).reduce(
      (sum: number, person: any) => sum + (work[person.id][String(day)] ? 1 : 0),
      0
    );
  const typeCount = (day: number, code: string) =>
    (people || []).reduce(
      (sum: number, person: any) => sum + (work[person.id][String(day)] === code ? 1 : 0),
      0
    );
  const countOf = (person: any) => days.filter((day: number) => work[person.id][String(day)]).length;
  [...(people || [])]
    .sort((a: any, b: any) => countOf(a) - countOf(b))
    .forEach((person: any) => {
      let guard = 0;
      while (countOf(person) < ctx.perPerson && guard < 200) {
        guard += 1;
        const options: any[] = [];
        days.forEach((day: number) => {
          if (work[person.id][String(day)]) return;
          if (dayTotal(day) >= DAY_HARD_MAX_PEOPLE) return;
          codes.forEach((code: any) => {
            const current = typeCount(day, code.key);
            // نوع مش موجود في اليوم ما ينفعش: لازم يفضل 2 على الأقل لكل نوع شغّال.
            if (current < 1) return;
            if (!rowValid({ ...work[person.id], [String(day)]: code.key }, person, ctx, relax)) return;
            const preferred = person.preferred_shift === code.key ? -5 : 0;
            options.push({ day, code: code.key, value: preferred - current });
          });
        });
        if (!options.length) break;
        options.sort((a, b) => a.value - b.value);
        work[person.id][String(options[0].day)] = options[0].code;
      }
    });
  return work;
}

// حلال حتمي: يبني الجدول من الصفر بعدة ترتيبات، يصلحه، ويختار الأفضل (أقل أخطاء ثم أعلى رضا).
export function solveRoster({ people, coverage, settings, calendar, attempts = 8 }: any) {
  const ctx = rosterContext({ people, settings, calendar, coverage });
  let best: any = null;
  let bestErrors: string[] = [];
  let bestSatisfaction = -1;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const rand = mulberry32(attempt * 7919 + 17);
    const raw = greedyBuild({ people, coverage, settings, calendar, ctx, rand, reverse: attempt % 2 === 1 });
    const fixed = balanceDayTypes({
      schedule: polishRoster({
        schedule: repairRoster({ schedule: raw, people, coverage, settings, calendar }),
        people,
        coverage,
        settings,
        calendar,
      }),
      people,
      coverage,
      settings,
      calendar,
    });
    const errors = validateRoster({ schedule: fixed, people, coverage, settings, calendar });
    const satisfaction = fairnessScore(satisfactionMap({ schedule: fixed, people, calendar }));
    if (
      !best ||
      errors.length < bestErrors.length ||
      (errors.length === bestErrors.length && satisfaction > bestSatisfaction)
    ) {
      best = fixed;
      bestErrors = errors;
      bestSatisfaction = satisfaction;
    }
    if (!errors.length) break;
  }
  return best || {};
}

// تحسين الرضا الحقيقي بتبديلات محافظة على صحة الجدول والتغطية بالحرف.
export function improveWishes({ schedule, people, coverage, settings, calendar, passes = 3 }: any) {
  const ctx = rosterContext({ people, settings, calendar, coverage });
  const { codes, days } = ctx;
  const work = JSON.parse(JSON.stringify(schedule || {}));
  (people || []).forEach((person: any) => {
    if (!work[person.id]) work[person.id] = {};
  });
  // الأولوية: رغبات الكلام (وزن 1000) قبل رغبات الأيام/الشفتات.
  // كاش للرغبات المحسوبة عشان الحلقة تفضل سريعة مع الأعداد الكبيرة.
  const wishCache = new Map<string, any>();
  const wishesOf = (person: any) => {
    if (!wishCache.has(person.id)) wishCache.set(person.id, personWishes(person, calendar));
    return wishCache.get(person.id);
  };
  // فيه رغبة شفت (عامة أو لأيام محددة)؟ بنستخدمها في تبديل أنواع الشفتات.
  const hasShiftWish = (person: any) => {
    const wishes = wishesOf(person);
    return Boolean(wishes.preferred_shift) || Object.keys(wishes.shift_days || {}).length > 0;
  };
  const statsCache = new Map<string, any>();
  const metOf = (person: any) => {
    if (!statsCache.has(person.id)) {
      statsCache.set(person.id, wishStats(person, work[person.id], calendar).percent);
    }
    return statsCache.get(person.id);
  };
  const pairOf = (a: any, b: any) => [metOf(a), metOf(b)];
  // العدالة: نقبل التبديل لو رفع الأقل رضا، أو ساب الأقل زي ما هو وزوّد المجموع.
  const betterPair = (before: number[], after: number[]) => {
    const minBefore = Math.min(...before);
    const minAfter = Math.min(...after);
    if (minAfter !== minBefore) return minAfter > minBefore;
    return after[0] + after[1] > before[0] + before[1];
  };
  const drop = (...ids: string[]) => ids.forEach((id) => statsCache.delete(id));
  const dayOfDate: Record<string, number> = {};
  (calendar || []).forEach((item: any) => {
    dayOfDate[item.date] = item.day;
  });
  // هل لسه فيه رغبة يوم (مفضّل/متجنب) مش متحققة؟ بنستخدمها عشان نتجاهل الأشخاص الجاهزين.
  const unmetDate = (person: any) => {
    const wishes = wishesOf(person);
    const row = work[person.id] || {};
    const worked = (date: string) => {
      const day = dayOfDate[date];
      return Boolean(day && row[String(day)]);
    };
    return (
      wishes.prefer_dates.some((date: string) => !worked(date)) ||
      wishes.avoid_dates.some((date: string) => worked(date))
    );
  };

  for (let pass = 0; pass < passes; pass += 1) {
    let improved = false;

    // 1) تبديل نوع الشفت بين شخصين في نفس اليوم (التغطية ما تتغيرش).
    for (const a of people || []) {
      for (const b of people || []) {
        if (a.id === b.id) continue;
        if (!hasShiftWish(a) && !hasShiftWish(b)) continue;
        for (const day of days) {
          const codeA = work[a.id][String(day)];
          const codeB = work[b.id][String(day)];
          if (!codeA || !codeB || codeA === codeB) continue;
          const before = pairOf(a, b);
          const rowA = { ...work[a.id], [String(day)]: codeB };
          const rowB = { ...work[b.id], [String(day)]: codeA };
          if (!rowValid(rowA, a, ctx) || !rowValid(rowB, b, ctx)) continue;
          work[a.id][String(day)] = codeB;
          work[b.id][String(day)] = codeA;
          drop(a.id, b.id);
          if (betterPair(before, pairOf(a, b))) improved = true;
          else {
            work[a.id][String(day)] = codeA;
            work[b.id][String(day)] = codeB;
            drop(a.id, b.id);
          }
        }
      }
    }

    // 2) تبديل أيام بين شخصين (كل واحد ياخد يوم التاني) لتلبية الأيام المفضلة/المتجنبة.
    for (const a of people || []) {
      for (const b of people || []) {
        if (a.id === b.id) continue;
        if (!unmetDate(a) && !unmetDate(b)) continue;
        const bDays = days.filter((day: number) => work[b.id][String(day)]);
        for (const dayA of days) {
          const codeA = work[a.id][String(dayA)];
          if (!codeA) continue;
          for (const dayB of bDays) {
            if (dayB === dayA) continue;
            const codeB = work[b.id][String(dayB)];
            if (!codeB) continue;
            if (work[a.id][String(dayB)] || work[b.id][String(dayA)]) continue;
            const before = pairOf(a, b);
            const rowA = { ...work[a.id] };
            delete rowA[String(dayA)];
            rowA[String(dayB)] = codeB;
            const rowB = { ...work[b.id] };
            delete rowB[String(dayB)];
            rowB[String(dayA)] = codeA;
            if (!rowValid(rowA, a, ctx) || !rowValid(rowB, b, ctx)) continue;
            work[a.id] = rowA;
            work[b.id] = rowB;
            drop(a.id, b.id);
            if (betterPair(before, pairOf(a, b))) improved = true;
            else {
              work[a.id] = { ...rowA };
              delete work[a.id][String(dayB)];
              work[a.id][String(dayA)] = codeA;
              work[b.id] = { ...rowB };
              delete work[b.id][String(dayA)];
              work[b.id][String(dayB)] = codeB;
              drop(a.id, b.id);
            }
          }
        }
      }
    }

    // 3) تفريغ أيام الإجازة/التجنب: شخص مشغول في يوم إجازة يسلّم شفته لشخص فاضي في نفس اليوم،
    // وياخد منه شفت في يوم مفيد له — التغطية تفضل زي ما هي بالحرف.
    let budget = 4000;
    for (const a of people || []) {
      const wishes = wishesOf(a);
      const badDates = new Set([...wishes.leave_dates, ...wishes.avoid_dates]);
      if (!badDates.size) continue;
      const badDays = days.filter(
        (day: number) => badDates.has(ctx.dateOf[day]) && work[a.id][String(day)]
      );
      for (const dayA of badDays) {
        if (budget <= 0) break;
        const codeA = work[a.id][String(dayA)];
        if (!codeA) continue;
        let moved = false;
        for (const b of people || []) {
          if (moved) break;
          if (b.id === a.id || work[b.id][String(dayA)]) continue;
          for (const dayB of days) {
            if (budget <= 0) break;
            budget -= 1;
            if (dayB === dayA) continue;
            const codeB = work[b.id][String(dayB)];
            if (!codeB || work[a.id][String(dayB)]) continue;
            const rowA = { ...work[a.id] };
            delete rowA[String(dayA)];
            rowA[String(dayB)] = codeB;
            if (!rowValid(rowA, a, ctx)) continue;
            // B ياخد شفت a في يوم إجازته، ويسيب شفته هو في dayB لـa.
            const rowB = { ...work[b.id], [String(dayA)]: codeA };
            delete rowB[String(dayB)];
            if (!rowValid(rowB, b, ctx)) continue;
            const before = pairOf(a, b);
            work[a.id] = rowA;
            work[b.id] = rowB;
            drop(a.id, b.id);
            if (betterPair(before, pairOf(a, b))) {
              improved = true;
              moved = true;
              break;
            }
            work[a.id] = { ...rowA };
            delete work[a.id][String(dayB)];
            work[a.id][String(dayA)] = codeA;
            work[b.id] = { ...rowB };
            delete work[b.id][String(dayA)];
            work[b.id][String(dayB)] = codeB;
            drop(a.id, b.id);
          }
        }
      }
    }

    // 4) وضع «الذكاء الاصطناعي يوزّعها»: عدد الأشخاص في اليوم حر، فمسموح ننقل شفت الشخص
    // ليوم طلبه بالذات أو ليوم يحبه (ونبعّده عن أيام الإجازة/التجنب) طالما القواعد لسه متحققة.
    if (aiFree(settings)) {
      // عدد الأيام اللي فيها نوع شفت أقل من 2 — التحسين ممنوع يزوّده.
      const holesNow = () => {
        let holes = 0;
        days.forEach((day: number) => {
          const total = (people || []).reduce(
            (sum: number, person: any) => sum + (work[person.id][String(day)] ? 1 : 0),
            0
          );
          if (!total) return;
          codes.forEach((code: any) => {
            const count = (people || []).reduce(
              (sum: number, person: any) =>
                sum + (work[person.id][String(day)] === code.key ? 1 : 0),
              0
            );
            if (count < DAY_MIN_PER_CODE) holes += 1;
          });
        });
        return holes;
      };
      for (const person of people || []) {
        const wishes = wishesOf(person);
        const dayWish = wishes.shift_days || {};
        const preferDates = wishes.prefer_dates || [];
        const badDates = new Set([...(wishes.leave_dates || []), ...(wishes.avoid_dates || [])]);
        const codeKeys = ctx.codes.map((code: any) => code.key);
        const codeFor = (day: number) => {
          const order =
            wishes.preferred_shift && codeKeys.includes(wishes.preferred_shift)
              ? [wishes.preferred_shift, ...codeKeys.filter((key: string) => key !== wishes.preferred_shift)]
              : codeKeys;
          return (
            order.find((code: string) =>
              rowValid({ ...work[person.id], [String(day)]: code }, person, ctx)
            ) || ''
          );
        };
        // بنقبل التغيير بس لو رضا الشخص زاد فعلًا، وإلا بنرجّع صفه زي ما كان.
        const attempt = (row: any) => {
          const snapshot = { ...work[person.id] };
          const before = metOf(person);
          const holesBefore = holesNow();
          work[person.id] = row;
          drop(person.id);
          // ممنوع نعدّي 6 أشخاص في اليوم بسبب نقل شفت.
          const over = days.some(
            (item: number) =>
              (people || []).reduce(
                (sum: number, other: any) => sum + (work[other.id][String(item)] ? 1 : 0),
                0
              ) > DAY_HARD_MAX_PEOPLE
          );
          if (!over && metOf(person) > before && holesNow() <= holesBefore) return true;
          work[person.id] = snapshot;
          drop(person.id);
          return false;
        };
        // يوم فاضي في صف الشخص نلاقي مكان ننقل منه شفت.
        const spareDay = (row: any) =>
          days.find(
            (other: number) =>
              row[String(other)] &&
              !dayWish[ctx.dateOf[other]] &&
              !preferDates.includes(ctx.dateOf[other])
          );
        let budget = 400;

        // (أ) رغبة «يوم معين بشفت معين» لسه مش متحققة.
        Object.keys(dayWish).forEach((date) => {
          if (budget <= 0) return;
          const day = dayOfDate[date];
          const code = dayWish[date];
          if (!day || !codeKeys.includes(code)) return;
          if (work[person.id][String(day)] === code) return;
          budget -= 1;
          const row = { ...work[person.id] };
          if (!row[String(day)]) {
            const spare = spareDay(row);
            if (!spare) return;
            delete row[String(spare)];
          }
          row[String(day)] = code;
          if (!rowValid(row, person, ctx)) return;
          if (attempt(row)) improved = true;
        });

        // (ب) يوم مفضل لسه فاضي عند الشخص.
        preferDates.forEach((date: string) => {
          if (budget <= 0) return;
          const day = dayOfDate[date];
          if (!day || work[person.id][String(day)]) return;
          const row = { ...work[person.id] };
          const spare = spareDay(row);
          if (!spare) return;
          const code = codeFor(day);
          if (!code) return;
          budget -= 1;
          delete row[String(spare)];
          row[String(day)] = code;
          if (!rowValid(row, person, ctx)) return;
          if (attempt(row)) improved = true;
        });

        // (ج) شفت واقع في يوم إجازة/تجنب — ننقله لأي يوم مسموح تاني.
        days.forEach((day: number) => {
          if (budget <= 0) return;
          if (!badDates.has(ctx.dateOf[day])) return;
          const code = work[person.id][String(day)];
          if (!code) return;
          budget -= 1;
          const target = days.find((other: number) => {
            if (other === day || work[person.id][String(other)]) return false;
            if (badDates.has(ctx.dateOf[other])) return false;
            const row = { ...work[person.id] };
            delete row[String(day)];
            row[String(other)] = code;
            return rowValid(row, person, ctx);
          });
          if (!target) return;
          const row = { ...work[person.id] };
          delete row[String(day)];
          row[String(target)] = code;
          if (attempt(row)) improved = true;
        });

        // (د) نوع الشفت نفسه: لو الشخص عنده شفت مفضل، نغيّر نوع شفته في يوم شغّال
        // بشرط ما نكسرش توازن اليوم (كل نوع شغّال يفضل 2 على الأقل).
        if (wishes.preferred_shift && codeKeys.includes(wishes.preferred_shift)) {
          days.forEach((day: number) => {
            if (budget <= 0) return;
            const current = work[person.id][String(day)];
            if (!current || current === wishes.preferred_shift) return;
            const counts: Record<string, number> = {};
            (people || []).forEach((other: any) => {
              const otherCode = work[other.id][String(day)];
              if (otherCode) counts[otherCode] = (counts[otherCode] || 0) + 1;
            });
            // النوع الحالي لازم يفضل 2 على الأقل، والنوع المفضل لازم يكون موجود عشان يبقى 2.
            if ((counts[current] || 0) - 1 < DAY_MIN_PER_CODE) return;
            if ((counts[wishes.preferred_shift] || 0) < 1) return;
            budget -= 1;
            const row = { ...work[person.id], [String(day)]: wishes.preferred_shift };
            if (!rowValid(row, person, ctx)) return;
            if (attempt(row)) improved = true;
          });
        }
      }
    }

    if (!improved) break;
  }
  return work;
}