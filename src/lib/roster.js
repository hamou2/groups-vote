// نسخة الواجهة من منطق الروستر: تقويم، تغطية، جدوى، تحقق، رضا.
// نفس قواعد السيرفر بالظبط، والسيرفر هو المرجع النهائي عند الحفظ والاعتماد.

import { personWishes } from './wishText';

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
export const SHIFT_ALIASES = { م: 'L', س: 'N' };

export function canonicalShift(key) {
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

// الحد الافتراضي لشفتات النوع الواحد للشخص في الشهر (م = L أو س = N).
export const DEFAULT_MAX_PER_CODE = 8;

export function maxPerCodeOf(settings) {
  if (aiFree(settings)) return DEFAULT_MAX_PER_CODE;
  const value = Number(settings && settings.max_per_code);
  return value > 0 ? value : DEFAULT_MAX_PER_CODE;
}

export function dayPlan(date, weekday, settings) {
  const holidays = settings && Array.isArray(settings.holidays) ? settings.holidays : [];
  const holiday = holidays.find((item) => item && item.date === date);
  if (holiday) {
    return { kind: 'holiday', effect: holiday.effect || 'none', coverage: holiday.coverage || {} };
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
  return { kind: 'normal', effect: 'normal', coverage: (settings && settings.default_coverage) || {} };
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
    coverage[String(day)] = counts;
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

export function cleanFlex(raw) {
  const mode = raw && ['fixed', 'manual', 'ai'].includes(raw.mode) ? raw.mode : 'fixed';
  const days = Array.isArray(raw && raw.days)
    ? [...new Set(raw.days.map(Number).filter((day) => day >= 1 && day <= 31))]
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

// وضع التوزيع بالذكاء الاصطناعي: مفيش حدود رقمية مفروضة عليه — هو اللي يوازن بنفسه.
export function aiFree(settings) {
  return Boolean(settings && settings.flexibility && settings.flexibility.mode === 'ai');
}

// ثوابت الجدول في وضع التوزيع بالذكاء الاصطناعي: 3 أيام عمل في الأسبوع كحد أقصى.
export const WEEKLY_MAX_DAYS = 3;

// المغترب: أيام عمله لازم تكون بلوك متصل ورا بعض (الجمعة/السبت والأيام الفاضية مش بتقطعه).
export function isExpat(person) {
  return Boolean(person && person.is_expat);
}

export function expatAvailableDays(person, coverage, calendar) {
  const leaves = Array.isArray(person && person.leave_dates) ? person.leave_dates : [];
  return (calendar || [])
    .filter((item) => {
      const row = coverage && coverage[String(item.day)];
      return !row || coverageTotal({ [item.day]: row }) > 0;
    })
    .filter((item) => !leaves.includes(item.date))
    .map((item) => item.day);
}

export function expatBlockError(person, row, coverage, calendar) {
  if (!isExpat(person)) return '';
  const available = expatAvailableDays(person, coverage, calendar);
  const table = row || {};
  const worked = available.filter((day) => table[String(day)]);
  if (worked.length < 2) return '';
  const first = available.indexOf(worked[0]);
  const last = available.indexOf(worked[worked.length - 1]);
  if (last - first + 1 === worked.length) return '';
  const gap = available.slice(first, last + 1).find((day) => !table[String(day)]);
  return `${person.name}: مغترب وأيامه لازم تكون ورا بعض — اليوم ${gap} فاضي في وسط البلوك`;
}

export function weekIndexOf(calendar) {
  const map = {};
  if (!calendar || !calendar.length) return map;
  const offset = Number(calendar[0].weekday) || 0;
  calendar.forEach((item) => {
    map[item.day] = Math.floor((Number(item.day) - 1 + offset) / 7);
  });
  return map;
}

const rowOf = (source, codes) => {
  const out = {};
  codes.forEach((code) => {
    out[code.key] = Math.max(0, Number(source && source[code.key]) || 0);
  });
  return out;
};

const rescaleRow = (row, target, codes) => {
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
};

// التغطية النهائية: أساس + أيام مختلفة (أنا أختارها أو الذكاء الاصطناعي يقترحها) + موازنة باقي الأيام للمطلوب.
export function resolveFlexCoverage({ settings, calendar, declared, required }) {
  const codes = codesOf(settings);
  const flex = cleanFlex(settings && settings.flexibility);
  const source =
    settings && settings.coverage && Object.keys(settings.coverage).length
      ? settings.coverage
      : buildCoverage(settings, calendar);
  const coverage = {};
  calendar.forEach((item) => {
    coverage[String(item.day)] = rowOf(source[String(item.day)], codes);
  });
  const dayTotal = (day) =>
    codes.reduce((sum, code) => sum + (coverage[String(day)][code.key] || 0), 0);
  const fixed = new Set();

  if (flex.mode === 'manual') {
    flex.days.forEach((day) => {
      if (!coverage[String(day)] || dayTotal(day) === 0) return;
      coverage[String(day)] = rescaleRow(coverage[String(day)], flex.count, codes);
      fixed.add(day);
    });
  } else if (flex.mode === 'ai' && declared && typeof declared === 'object') {
    // ممكن رقم كلي لليوم أو عدد لكل نوع على حدة: {"5": {"L": 2, "N": 3}}.
    const clampRow = (row) => {
      const out = {};
      codes.forEach((code) => {
        out[code.key] = Math.min(60, Math.max(0, Number(row[code.key]) || 0));
      });
      return out;
    };
    calendar
      .map((item) => item.day)
      .filter((day) => dayTotal(day) > 0 && declared[String(day)] !== undefined)
      .map((day) => {
        const raw = declared[String(day)];
        const row = raw && typeof raw === 'object' ? clampRow(rowOf(raw, codes)) : null;
        const target = row
          ? codes.reduce((sum, code) => sum + row[code.key], 0)
          : Math.max(0, Math.min(60, Math.round(Number(raw) || 0)));
        return { day, row, target };
      })
      .filter((item) => {
        const diff = Math.abs(item.target - dayTotal(item.day));
        return diff >= 1 && diff <= flex.delta;
      })
      .sort((a, b) => Math.abs(b.target - dayTotal(b.day)) - Math.abs(a.target - dayTotal(a.day)))
      .slice(0, flex.days_limit)
      .forEach((item) => {
        coverage[String(item.day)] = item.row
          ? item.row
          : rescaleRow(coverage[String(item.day)], item.target, codes);
        fixed.add(item.day);
      });
  }

  const need = Number(required) || 0;
  const days = calendar.map((item) => item.day);
  // أيام الإجازة (الجمعة/السبت) والأعياد اللي تغطيتها صفر: مفيش شفتات فيها، والتوزيع بيتخطاها.
  const closed = new Set(
    calendar
      .filter((item) => dayPlan(item.date, item.weekday, settings).effect === 'none')
      .map((item) => item.day)
  );
  // أي تغطية قديمة محفوظة على يوم إجازة بتتشال، عشان اليوم يفضل فاضي بالكامل.
  closed.forEach((day) => {
    coverage[String(day)] = rowOf({}, codes);
    fixed.delete(day);
  });
  const workable = days.filter((day) => !closed.has(day));
  const usable = workable.length ? workable : days;
  // لو كل أيام العمل اتحددت، نسمح بالتوازن عليها برضه عشان مجموع الشفتات يظبط.
  if (usable.length && usable.every((day) => fixed.has(day))) fixed.clear();
  const open = usable.filter((day) => !fixed.has(day) && dayTotal(day) > 0);
  const pool = open.length ? open : usable.filter((day) => !fixed.has(day));
  const weekOf = weekIndexOf(calendar);
  const weekTotal = (index) =>
    days.reduce((sum, day) => (weekOf[day] === index ? sum + dayTotal(day) : sum), 0);
  const weekDays = {};
  days.forEach((day) => {
    if (dayTotal(day) <= 0) return;
    const index = weekOf[day];
    weekDays[index] = (weekDays[index] || 0) + 1;
  });
  const activeDays = (index) => Math.max(1, weekDays[index] || 0);
  const choose = (sign) =>
    pool.reduce((best, day) => {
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
  return coverage;
}

export function feasibility(coverage, peopleCount, settings) {
  const perPerson = Number((settings && settings.shifts_per_person) || 0);
  const required = Math.max(0, Number(peopleCount) || 0) * Math.max(0, perPerson);
  const available = coverageTotal(coverage);
  return { required, available, diff: available - required, ok: available === required };
}

export function suggestCoverage(coverage, settings, required) {
  const codes = codesOf(settings).map((code) => code.key);
  const out = JSON.parse(JSON.stringify(coverage || {}));
  const days = Object.keys(out).sort((a, b) => Number(a) - Number(b));
  if (!days.length || !codes.length) return out;
  const dayTotal = (day) => coverageTotal({ [day]: out[day] });
  const active = days.filter((day) => dayTotal(day) > 0);
  const pool = active.length ? active : days;
  let diff = Number(required) - coverageTotal(out);
  let guard = 0;
  while (diff !== 0 && guard < 50000) {
    guard += 1;
    const day =
      diff > 0
        ? pool.reduce((best, item) => (dayTotal(item) < dayTotal(best) ? item : best), pool[0])
        : pool.reduce((best, item) => (dayTotal(item) > dayTotal(best) ? item : best), pool[0]);
    const row = out[day] || {};
    const pick = codes.reduce(
      (best, key) => ((row[key] || 0) > (row[best] || 0) ? key : best),
      codes[0]
    );
    if (diff > 0) {
      row[pick] = (row[pick] || 0) + 1;
      diff -= 1;
    } else {
      if (!(row[pick] > 0)) break;
      row[pick] -= 1;
      diff += 1;
    }
    out[day] = row;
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
  const free = aiFree(settings);
  const maxConsecutive = free ? WEEKLY_MAX_DAYS : Number((settings && settings.max_consecutive) || 3);
  const restAfterNight = !(settings && settings.rest_after_night === false);
  const days = calendar.map((item) => item.day);
  const dateOf = {};
  calendar.forEach((item) => {
    dateOf[item.day] = item.date;
  });
  const table = schedule || {};

  (people || []).forEach((person) => {
    const row = table[person.id] || {};
    const worked = days.filter((day) => row[String(day)]);
    if (worked.length !== perPerson) {
      errors.push(`${person.name}: ${worked.length} شفت بدل ${perPerson}`);
    }
    if (!person.allow_extra_shifts && !free && !isExpat(person)) {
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
    // المغترب مفيش عليه حد أيام متتالية ولا حد أسبوعي، بس أيامه لازم تكون بلوك واحد.
    if (isExpat(person)) {
      const blockError = expatBlockError(person, row, coverage, calendar);
      if (blockError) errors.push(blockError);
    } else {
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
    }
    if (free && !isExpat(person)) {
      // ثابت: ممنوع أكثر من 3 أيام عمل في الأسبوع الواحد.
      const weekOf = weekIndexOf(calendar);
      const weekCount = {};
      worked.forEach((day) => {
        const index = weekOf[day];
        weekCount[index] = (weekCount[index] || 0) + 1;
        if (weekCount[index] === WEEKLY_MAX_DAYS + 1) {
          errors.push(`${person.name}: أكثر من ${WEEKLY_MAX_DAYS} أيام عمل في الأسبوع عند يوم ${day}`);
        }
      });
    }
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
    });
  });

  return errors;
}

// وزن رغبة الكلام أعلى من رغبة القوائم: القواعد أولًا، ثم الكلام، ثم الأيام/الشفتات.
export const TEXT_WEIGHT = 3;

const KIND_LABEL = { leave: 'إجازة', prefer: 'يفضّل', avoid: 'يتجنب' };

// الرضا الحقيقي: كل رغبة (قائمة أو من الكلام) = بند، والنسبة مرجّحة لصالح رغبات الكلام.
export function wishStats(person, row, calendar) {
  const table = row || {};
  const worked = (calendar || []).filter((item) => table[String(item.day)]);
  const workedDates = new Set(worked.map((item) => item.date));
  const wishes = personWishes(person, calendar || []);
  const items = [];
  const seen = new Set();

  ['leave', 'prefer', 'avoid'].forEach((kind) => {
    const list =
      kind === 'leave' ? wishes.leave_dates : kind === 'prefer' ? wishes.prefer_dates : wishes.avoid_dates;
    const fromText =
      kind === 'leave' ? wishes.text_leave : kind === 'prefer' ? wishes.text_prefer : wishes.text_avoid;
    list.forEach((date) => {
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
  const textMet = items.filter((item) => item.source === 'text' && item.met).length;
  return { items, met, total, score, max, percent, priority: textMet * 1000 + (met - textMet) };
}

export function satisfactionMap({ schedule, people, calendar }) {
  const table = schedule || {};
  const map = {};
  (people || []).forEach((person) => {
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