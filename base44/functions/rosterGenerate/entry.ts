import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { adminGroup, audit, requireAdmin } from '../../shared/adminAuth.ts';
import { personWishes } from '../../shared/wishText.ts';
import {
  DAY_HARD_MAX_PEOPLE,
  DAY_MAX_PEOPLE,
  DAY_MIN_PER_CODE,
  WEEKLY_MAX_DAYS,
  balanceDayTypes,
  buildCalendar,
  canonicalShift,
  codesOf,
  cleanFlex,
  coverageFromTable,
  coverageTotal,
  emptyCounts,
  fairnessScore,
  feasibility,
  fillDayHoles,
  improveWishes,
  maxPerCodeOf,
  overallSatisfaction,
  repairRoster,
  resolveFlexCoverage,
  satisfactionMap,
  solveRoster,
  topUpShifts,
  validateRoster,
  wishFirstBuild,
} from '../../shared/roster.ts';

const MAX_ATTEMPTS = 3;

// سكيما صريحة: كل شخص وكل يوم مطلوبين بالاسم، والقيمة رمز من الرموز أو نص فاضي.
function buildSchema(people, calendar, codeKeys, flexMode) {
  const dayProps = {};
  calendar.forEach((item) => {
    dayProps[String(item.day)] = { type: 'string', enum: ['', ...codeKeys] };
  });
  const requiredDays = calendar.map((item) => String(item.day));
  const scheduleProps = {};
  people.forEach((person) => {
    scheduleProps[person.id] = {
      type: 'object',
      properties: dayProps,
      required: requiredDays,
    };
  });
  const properties: Record<string, any> = {
    schedule: {
      type: 'object',
      properties: scheduleProps,
      required: people.map((person) => person.id),
    },
    wishes_report: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          person: { type: 'string' },
          met: { type: 'number' },
          missed: { type: 'number' },
          ratio: { type: 'number' },
        },
        required: ['person'],
      },
    },
    notes: { type: 'string' },
  };
  if (flexMode === 'ai') {
    const totals = {};
    calendar.forEach((item) => {
      const counts = {};
      codeKeys.forEach((key) => {
        counts[key] = { type: 'number' };
      });
      totals[String(item.day)] = { type: 'object', properties: counts };
    });
    properties.day_totals = { type: 'object', properties: totals };
  }
  return { type: 'object', properties, required: ['schedule'] };
}

function asArray(result) {
  if (!result) return [];
  return Array.isArray(result) ? result : result.items || [];
}

function normalizeSchedule(raw, people, calendar, codes) {
  const table = {};
  const keys = Object.keys(raw || {});
  people.forEach((person) => {
    const source =
      raw && raw[person.id]
        ? raw[person.id]
        : raw && raw[person.name]
          ? raw[person.name]
          : keys.find((key) => String(key).trim() === person.name)
            ? raw[keys.find((key) => String(key).trim() === person.name)]
            : {};
    const row = {};
    calendar.forEach((item) => {
      const code = canonicalShift(source && source[String(item.day)]);
      if (codes.includes(code)) row[String(item.day)] = code;
    });
    table[person.id] = row;
  });
  return table;
}

function buildPrompt({ schedule, settings, people, calendar, coverage, codes }) {
  const perPerson = Number(settings.shifts_per_person) || 0;
  const maxPerCode = maxPerCodeOf(settings);
  const flex = cleanFlex(settings.flexibility);
  const freeCaps = flex.mode === 'ai';
  const nightKeys = codes.filter((code) => code.shift_type === 'night').map((code) => code.key).join(' أو ') || 'لا يوجد';
  const dayKeys = codes.filter((code) => code.shift_type === 'day').map((code) => code.key).join(' أو ') || 'لا يوجد';
  const totalCoverage = calendar.reduce(
    (sum, item) =>
      sum +
      codes.reduce((inner, code) => inner + ((coverage[String(item.day)] || {})[code.key] || 0), 0),
    0
  );
  const weekendDays = (settings.weekend_days || []).map(Number);
  const weekendItems = calendar.filter((item) => weekendDays.includes(item.weekday));
  const holidayItems = calendar.filter((item) =>
    (settings.holidays || []).some((holiday) => holiday && holiday.date === item.date)
  );
  const days = calendar.map((item) => `${item.day}=${item.date} (${item.weekday_name})`);
  const coverageLines = calendar.map(
    (item) =>
      `يوم ${item.day} (${item.weekday_name}): ${codes
        .map((code) => `${code.key}=${(coverage[String(item.day)] || {})[code.key] || 0}`)
        .join(', ')}`
  );
  const peopleLines = people.map((person) => {
    const parts = [`المعرف: ${person.id}`, `الاسم: ${person.name}`];
    parts.push(`الأولوية: ${person.priority === 'high' ? 'عالي' : 'عادي'}`);
    if (person.is_expat)
      parts.push(
        'مغترب: أيام عمله لازم تكون بلوك متصل ورا بعض من غير أي فاصل — مفيش حد 3 أيام في الأسبوع ومفيش حد للأيام المتتالية بالنسبة له، ويقدر يشتغل أيام العمل كلها لحد إجازته'
      );
    if (person.prev_satisfaction) parts.push(`رضا الشهر الماضي: ${person.prev_satisfaction}%`);
    if (person.leave_dates && person.leave_dates.length)
      parts.push(`إجازة/لا يستطيع (ممنوع تمامًا): ${person.leave_dates.join(', ')}`);
    if (person.prefer_dates && person.prefer_dates.length)
      parts.push(`يفضّل أيام: ${person.prefer_dates.join(', ')}`);
    if (person.avoid_dates && person.avoid_dates.length)
      parts.push(`يتجنب أيام: ${person.avoid_dates.join(', ')}`);
    if (person.preferred_shift) parts.push(`يفضّل شفت: ${person.preferred_shift}`);
    if (person.allow_extra_shifts)
      parts.push(`مسموح له بالزيادة عن ${maxPerCode} شفت من نفس النوع`);
    if (person.text_leave && person.text_leave.length)
      parts.push(`من الكلام — ممنوع العمل (أولوية عالية): ${person.text_leave.join(', ')}`);
    if (person.text_prefer && person.text_prefer.length)
      parts.push(`من الكلام — يفضّل العمل (أولوية عالية): ${person.text_prefer.join(', ')}`);
    if (person.text_avoid && person.text_avoid.length)
      parts.push(`من الكلام — يتجنب العمل (أولوية عالية): ${person.text_avoid.join(', ')}`);
    if (person.text_shift)
      parts.push(`من الكلام — الشفت المفضل (أولوية عالية): ${person.text_shift}`);
    const shiftDays = person.shift_days || {};
    const shiftDayList = Object.keys(shiftDays)
      .map((date) => {
        const item = calendar.find((entry) => entry.date === date);
        return item ? `يوم ${item.day} = ${shiftDays[date]}` : '';
      })
      .filter(Boolean);
    if (shiftDayList.length)
      parts.push(
        `من الكلام — يريد بالذات هذه الشفتات في هذه الأيام (أولوية عالية): ${shiftDayList.join('، ')}`
      );
    const split = person.shift_counts || {};
    const splitKeys = Object.keys(split).filter((key) => Number(split[key]) > 0);
    if (splitKeys.length >= 2)
      parts.push(
        `عايز توزيع شفتاته بين الأنواع كده بالظبط (أولوية عالية): ${splitKeys
          .map((key) => `${key} = ${split[key]} شفت`)
          .join('، ')}`
      );
    if (person.note) parts.push(`رغباته/ملاحظاته (مكتوبة بحرية): ${person.note}`);
    return `- ${parts.join(' | ')}`;
  });

  return `أنت خبير جدولة نوبتجيات تمريض في مستشفى جامعي، وشغلك إخراج جدول شهر كامل صحيح 100% — مش تقدير.

قواعد إلزامية (أي مخالفة واحدة تعني أن الجدول مرفوض):
1) كل شخص يعمل بالظبط ${perPerson} شفت في الشهر — لا أقل ولا أكثر. مجموع الشفتات = ${people.length} شخص × ${perPerson} = ${totalCoverage} شفت.
${
    freeCaps
      ? '2) جدول التغطية المذكور تحت هو نقطة البداية: التزم بيه في الأيام اللي مش هتغيّرها، والأيام اللي تغيّرها (عدد كل نوع على حدة) اكتبها في day_totals.'
      : '2) في كل يوم: عدد كل رمز يساوي رقمه في جدول التغطية بالحرف — مفيش زيادة ولا نقصان في أي يوم.'
  }
3) الشخص الواحد شفت واحد بس في اليوم.
4) ممنوع أي شفت في تواريخ «إجازة/لا أستطيع» المذكورة للشخص.
5) نايت ورا نايت مسموح عادي لأي شخص — مفيش راحة إجبارية بين ليلتين ورا بعض.${
    settings.rest_after_night === false
      ? ''
      : ` لكن ممنوع شفت صباحي (${dayKeys}) في اليوم اللي بعد أي شفت ليلي (${nightKeys}) لنفس الشخص — مثال: لو عنده ${nightKeys} يوم 5 يبقى ممنوع ${dayKeys} يوم 6.`
  }
${
    freeCaps
      ? `6) ثوابت ممنوع تكسرها: ممنوع أي شخص يشتغل أكتر من ${WEEKLY_MAX_DAYS} أيام في الأسبوع الواحد (الأسبوع من الأحد للسبت)، وممنوع أكتر من ${WEEKLY_MAX_DAYS} أيام متتالية، وممنوع عدد شفتات أي نوع واحد (${codes
          .map((code) => code.key)
          .join(' / ')}) للشخص الواحد يزيد عن ${maxPerCode} شفت في الشهر كله — إلا الشخص المكتوب في بياناته «مسموح له بالزيادة». يعني ${perPerson} شفت تتقسم على الأنواع بأي شكل (${maxPerCode} و${Math.max(0, perPerson - maxPerCode)} أو ${Math.round(perPerson / 2)} و${perPerson - Math.round(perPerson / 2)}) بس مفيش نوع يعدي ${maxPerCode}. غير كده أنت حر توازن الشفتات بنفسك — مفيش حد ياخد كل الليالي أو كل الصباحي — وتلبي أكبر قدر من الرغبات.`
      : `6) ممنوع يزيد العمل المتتالي لأي شخص عن ${settings.max_consecutive} أيام. وممنوع كمان يزيد عدد شفتات أي رمز واحد (${codes
          .map((code) => code.key)
          .join(' / ')}) للشخص الواحد عن ${maxPerCode} شفت في الشهر كله — إلا الشخص المكتوب في بياناته «مسموح له بالزيادة».`
  }
7) الأيام اللي تغطيتها كلها أصفار تفضل فاضية تمامًا للجميع.
8) استخدم أرقام الأيام من 1 إلى ${calendar.length} زي ما هي بالظبط، ومتغيّرش عدد أيام الشهر ولا تزوّد أيام.
9) وزّع شفتات كل شخص على الشهر كله من أوله لآخره — ممنوع تكديسها في أول الشهر: ${perPerson} شفت على ${calendar.length} يوم يعني تقريبًا شفت كل ${Math.max(1, Math.round(calendar.length / Math.max(1, perPerson)))} يوم.${
    flex.mode === 'ai'
      ? `\n10) عندك حرية كاملة تغيّر عدد الأشخاص في أي يوم لكل نوع على حدة — مثلًا عادي جدًا تحط 3 ${nightKeys} في يوم بدل 2، أو تقلل نوع وتزوّد التاني. بس القواعد دي ثابتة وممنوع كسرها: أي نوع شفت شغّال في اليوم لازم ${DAY_MIN_PER_CODE} على الأقل (ممنوع ${nightKeys} لوحده أو ${dayKeys} لوحده في اليوم)، ومجموع الأشخاص في اليوم ${DAY_MAX_PEOPLE} كأقصى في الحالة العادية، ومسموح ${DAY_HARD_MAX_PEOPLE} في اليوم بس لما تحتاجها عشان مجموع الشفتات يظبط (خليها في أقل عدد أيام ممكن). اكتب في day_totals كل يوم غيّرت أعداده بالشكل {"رقم اليوم": {"${codes.map((code) => code.key).join('": 0, "')}": 0}}. المهم إن مجموع الشفتات الكلي يفضل ${totalCoverage} بالظبط، والأيام اللي تغطيتها صفر تفضل فاضية.\n11) الهدف الأول بعد القواعد: أعلى نسبة رضا لكل شخص على حدة. راجع رغبات كل شخص بند بند (أيام طلبها بشفت معين، أيام مفضلة، أيام متجنبة) ولبّي أكبر عدد ممكن منها لكل واحد، ورتّب أولويتك للأشخاص الأقل رضا — الرضا مش متوسط عام، إحنا عايزين كل شخص ياخد أقصى اللي يقدر عليه.`
      : ''
  }

${
    people.some((person) => person.is_expat)
      ? `قاعدة إضافية إلزامية (المغترب): أي شخص مكتوب في بياناته «مغترب» لازم أيام شغله تكون بلوك واحد متصل ورا بعض — ممنوع أي يوم شغل فاضي بين أول يوم شغل وآخر يوم شغل ليه. مفيش عليه حد 3 أيام في الأسبوع ومفيش عليه حد أيام متتالية، ويقدر يشتغل أيام العمل كلها لحد إجازته. الأيام اللي تغطيتها صفر (زي الجمعة والسبت لو مش في التغطية) وأيام إجازته مش بتقطع البلوك — بتتحسب كأنها مش موجودة، فلو شغله وقف يومين عطلة ورجع تاني يبقى لسه بلوك واحد متصل ومفيش مشكلة. ولو المغترب طالب نايت، بلوكده كله يبقى نايت — مسموح له نايت ورا نايت من غير راحة في النص — بس ممنوع ياخد 12 نايت كلهم: لازم شفت واحد على الأقل من نوع تاني (خليه أول يوم في البلوك).
`
      : ''
  }طريقة التنفيذ
      : ''
  }طريقة التنفيذ (اتبعها بالترتيب حرفيًا):
أ) اكتب لنفسك جدول «كل يوم → المطلوب من كل رمز».
ب) ابدأ بالأيام اللي تغطيتها أعلى، واسند كل شفت لشخص بيحقق: (1) مسموح له في اليوم، (2) لسه محتاج شفتات، (3) عنده رغبة في اليوم أو الشفت، (4) أولوية أعلى أو رضا أقل.
ج) حافظ على عدّاد «المتبقي» لكل شخص، وقلّله مع كل إسناد.
د) في آخر الشهر: أي شخص ناقص، اسنده في أقرب يوم فيه نقص ومسموح له. وأي يوم فيه نقص، كمّله بأشخاص عندهم رصيد. ولو الأيام خلصت، اعمل تبديل: شيل شفت من شخص عنده زيادة وحطه للناقص في يوم مسموح له. متخرجش قبل ما الكل يوصل ${perPerson} بالظبط وكل يوم يطابق التغطية.

ترتيب الأولويات إلزامي وبهذا التسلسل بالحرف:
1) القواعد الإلزامية أعلاه (العدد، التغطية، الإجازات المسجلة، الراحة بعد النايت، المتتالي) — لا تُكسر أبدًا حتى لو ضاع أي رغبة.
2) رغبات الكلام المكتوب (السطور اللي بتبدأ بـ«من الكلام — ...»): دي أهم من أي رغبة في القوائم، وهدفك تلبية أكبر عدد ممكن من أيامها لكل شخص على قد ما تقدر بدون كسر القواعد. لو تعارضت رغبة كلام مع رغبة قائمة، الكلام بيكسب.
3) بعد كده رغبات الأيام والشفتات المسجلة في القوائم (يفضّل أيام / يتجنب أيام / شفت مفضل — م = L صباحي، س = N نايت).
4) ثم العدالة: ممنوع تسيب أي شخص نسبة رضاه أقل من 50% — لو حد واطي خد أيام من اللي نسبتهم عالية وحطها له. وتوزيع الليلي بفرق ≤ 2 بين الأشخاص، وعدم تحميل نفس الشخص كل عطلات الأسبوع، ورضا الشهر الماضي الأقل، والأولوية العالية.
الرغبات كلها مرنة: تُلبّى بقدر الإمكان ولا تكسر أي قاعدة إلزامية. سطر «رغباته/ملاحظاته» نص حر بالعربي — افهمه بنفسك واستخرج منه أيام الإجازة والأيام المفضلة أو المتجنبة والشفت المفضل وطبّقه كأولوية كلام.

راجع بنفسك قبل الإخراج: مجموع شفتات كل شخص = ${perPerson}؟ ${
    freeCaps
      ? `كل يوم مطابق للعدد اللي كتبته في day_totals؟ مفيش شخص فوق ${WEEKLY_MAX_DAYS} أيام في الأسبوع ومفيش تكديس؟`
      : `كل يوم مطابق للتغطية بالحرف؟ المتتالي ≤ ${settings.max_consecutive}؟`
  } مفيش شفت في يوم إجازة؟ مفيش ليلي ورا ليلي؟ لو أي حاجة مش مظبوطة صلّحها الأول وبعدين أخرج.

القسم: ${schedule.department || 'غير محدد'} — الشهر ${schedule.month}/${schedule.year} — عدد أيام الجدول ${calendar.length}.

الرموز المفعّلة: ${codes.map((code) => `${code.key} (${code.name}، ${code.shift_type === 'night' ? 'ليل' : 'نهار'})`).join('، ')}.

عطلات الأسبوع: ${weekendItems.length ? weekendItems.map((item) => `${item.day} (${item.date})`).join('، ') : 'لا يوجد'}.
الإجازات الرسمية: ${holidayItems.length ? holidayItems.map((item) => `${item.day} (${item.date})`).join('، ') : 'لا يوجد'}.

الأيام: ${days.join('، ')}.

${
    freeCaps
      ? 'التغطية الحالية لكل يوم (نقطة البداية — تقدر تغيّرها واكتب التغيير في day_totals):'
      : 'التغطية المطلوبة لكل يوم (إلزامية بالحرف):'
  }
${coverageLines.join('\n')}

الأشخاص (${people.length}) والرغبات:
${peopleLines.join('\n')}

أخرج JSON بالشكل: {"schedule": {"<معرف الشخص>": {"<رقم اليوم>": "<رمز>"}}, "wishes_report": [{"person": "<الاسم>", "met": 0, "missed": 0, "ratio": 0}], "notes": "ملاحظات قصيرة"}. استخدم معرف الشخص كما هو، وأرقام الأيام من 1 إلى ${calendar.length}، والرموز من القائمة أعلاه فقط. ممنوع ترجع جدول فاضي: لازم كل شخص وكل يوم من 1 إلى ${calendar.length} يكونوا موجودين، واليوم اللي مش فيه شفت سيب قيمته نص فاضي "".${
    flex.mode === 'ai' ? ' وضيف كمان day_totals بأيام التغيير فقط.' : ''
  }`;
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const services = base44.asServiceRole.entities;
    const admin = await requireAdmin(services, body.token);
    if (!admin) return Response.json({ error: 'الجلسة انتهت، سجّل دخول من جديد.' }, { status: 401 });
    const group = adminGroup(admin);

    const scheduleId = String(body.schedule_id || '');
    if (!scheduleId) return Response.json({ error: 'الجدول غير محدد.' }, { status: 400 });

    const schedule = await services.RosterSchedule
      .get(scheduleId)
      .catch((error) => (error.status === 404 ? null : Promise.reject(error)));
    if (!schedule || schedule.group !== group) {
      return Response.json({ error: 'الجدول غير موجود.' }, { status: 404 });
    }
    if (schedule.status === 'approved') {
      return Response.json({ error: 'الجدول معتمد ومقفول.' }, { status: 400 });
    }

    const settingsRow = asArray(
      await services.RosterSettings.filter({ schedule_id: scheduleId }, { limit: 1 })
    )[0];
    if (!settingsRow) return Response.json({ error: 'احفظ إعدادات الجدول الأول.' }, { status: 400 });

    const personRows = asArray(
      await services.RosterPerson.filter({ schedule_id: scheduleId }, { limit: 200 })
    );
    if (!personRows.length) {
      return Response.json({ error: 'ضيف الأشخاص والرغبات قبل التوليد.' }, { status: 400 });
    }
    const wishRows = asArray(
      await services.RosterWish.filter({ schedule_id: scheduleId }, { limit: 500 })
    );
    const calendar = buildCalendar(schedule.year, schedule.month, settingsRow.days_count);
    const people = personRows
      .sort((a, b) => (a.order || 0) - (b.order || 0))
      .map((person) => {
        const mine = wishRows.filter((wish) => wish.person_id === person.id);
        const pick = (kind) =>
          mine
            .filter((wish) => wish.kind === kind)
            .flatMap((wish) => (Array.isArray(wish.dates) ? wish.dates : []));
        const base = {
          id: person.id,
          name: person.name,
          priority: person.priority || 'normal',
          is_expat: Boolean(person.is_expat),
          prev_satisfaction: person.prev_satisfaction || 0,
          preferred_shift: person.preferred_shift || '',
          note: person.note || '',
          allow_extra_shifts: Boolean(person.allow_extra_shifts),
          leave_dates: pick('leave'),
          avoid_dates: pick('avoid'),
          prefer_dates: pick('prefer'),
        };
        return { ...base, ...personWishes(base, calendar) };
      });
    const settings = settingsRow;
    const codes = codesOf(settings);
    const codeKeys = codes.map((code) => code.key);
    const flex = cleanFlex(settings.flexibility);
    const required = people.length * (Number(settings.shifts_per_person) || 0);
    const coverage = resolveFlexCoverage({ settings, calendar, declared: null, required });
    const schema = buildSchema(people, calendar, codeKeys, flex.mode);

    const check = feasibility(coverage, people.length, settings);
    if (!check.ok) {
      const activeDays = calendar.filter(
        (item) => coverageTotal({ [item.day]: coverage[String(item.day)] }) > 0
      ).length;
      const maxShifts = activeDays * DAY_HARD_MAX_PEOPLE;
      const minShifts = activeDays * DAY_MIN_PER_CODE * codeKeys.length;
      return Response.json(
        {
          error: `الأرقام مش متساوية: مطلوب ${check.required} شفت، وأيام العمل (${activeDays} يوم) بتاخد من ${minShifts} لـ ${maxShifts} شفت — أقل ${DAY_MIN_PER_CODE} لكل نوع في اليوم وأقصى ${DAY_HARD_MAX_PEOPLE} أشخاص في اليوم. قلّل شفتات الفرد أو زوّد أيام العمل.`,
        },
        { status: 400 }
      );
    }

    const prompt = buildPrompt({ schedule, settings, people, calendar, coverage, codes });
    const shortfall = () =>
      people
        .map(
          (person) =>
            `${person.name}: ${Object.keys(table[person.id] || {}).length}/${settings.shifts_per_person}`
        )
        .join('، ');
    let table = {};
    let notes = '';
    let attempts = 0;
    let errors = [];
    let filled = false;
    let activeCoverage = coverage;
    let aiError = '';

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      attempts = attempt + 1;
      let raw = null;
      try {
        raw = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt:
          attempt === 0
            ? prompt
            : `${prompt}\n\nده الجدول اللي اقترحته قبل كده:\n${JSON.stringify(table)}\n\nعدد شفتات كل شخص حاليًا (المسند/${settings.shifts_per_person} المطلوب):\n${shortfall()}\n\nوفيه المشاكل دي ولازم تتصلح بأقل تعديل ممكن (غيّر الخلايا الغلط بس وسيب السليم زي ما هو):\n${errors
                .slice(0, 40)
                .map((item) => `- ${item}`)
                .join('\n')}\nأخرج نفس شكل الـJSON بعد التصحيح، وتأكد إن كل شخص وصل ${settings.shifts_per_person} شفت بالظبط.`,
        response_json_schema: schema,
        });
      } catch (llmError) {
        // لو موديل الذكاء الاصطناعي رفض الطلب، منوقفش التوليد: بنكمّل بالحلال الداخلي
        // وبعدين نعرض للمستخدم المشاكل الحقيقية اللي في الجدول بدل رسالة خطأ تقنية.
        aiError = String(llmError && llmError.message ? llmError.message : llmError).slice(0, 300);
        console.log('roster ai failed', aiError);
        break;
      }
      let answer = raw;
      if (typeof answer === 'string') {
        try {
          answer = JSON.parse(answer);
        } catch (parseError) {
          answer = {};
        }
      }
      console.log('roster ai answer', JSON.stringify(answer).slice(0, 700));
      table = normalizeSchedule(answer && answer.schedule, people, calendar, codeKeys);
      filled = Object.values(table).some((row) => Object.keys(row).length > 0);
      if (!filled) break;
      notes = String((answer && answer.notes) || '').slice(0, 2000);
      const attemptCoverage =
        flex.mode === 'ai' && answer && answer.day_totals
          ? resolveFlexCoverage({ settings, calendar, declared: answer.day_totals, required })
          : coverage;
      activeCoverage = attemptCoverage;
      errors = validateRoster({
        schedule: table,
        people,
        coverage: attemptCoverage,
        settings,
        calendar,
      });
      if (!errors.length) break;
    }

    if (aiError && !notes) {
      notes = 'تم توليد الجدول بالمحرك الداخلي بدون مساعدة الذكاء الاصطناعي.';
    }

    let repaired = false;
    let candidateInfo: any = null;
    let source = 'ai';
    // في وضع التوزيع الحر: جدول مبني على الرغبات من الأول (كل شخص ياخد اللي طلبه بالذات)،
    // وبنقارنه بجدول الذكاء الاصطناعي ونختار الأعلى رضا مع أقل أخطاء.
    let wishCandidate: any = null;
    if (flex.mode === 'ai') {
      const rawWish = wishFirstBuild({ people, settings, calendar, coverage });
      // بنسدّ أي يوم فيه نوع لوحده (أقل من 2) قبل المقارنة، عشان الجدول المبني على
      // الرغبات ميتشالش بسبب قاعدة اليوم الواحد.
      const wishTable = fillDayHoles({
        schedule: balanceDayTypes({
          schedule: rawWish,
          people,
          coverage: coverageFromTable({ schedule: rawWish, people, settings, calendar }),
          settings,
          calendar,
        }),
        people,
        coverage: coverageFromTable({ schedule: rawWish, people, settings, calendar }),
        settings,
        calendar,
      });
      const wishCoverage = coverageFromTable({ schedule: wishTable, people, settings, calendar });
      const wishErrors = validateRoster({
        schedule: wishTable,
        people,
        coverage: wishCoverage,
        settings,
        calendar,
      });
      const aiScore = fairnessScore(satisfactionMap({ schedule: table, people, calendar }));
      const wishScore = fairnessScore(satisfactionMap({ schedule: wishTable, people, calendar }));
      if (
        !filled ||
        wishErrors.length < errors.length ||
        (wishErrors.length === errors.length && wishScore > aiScore)
      ) {
        wishCandidate = { table: wishTable, errors: wishErrors, coverage: wishCoverage, source: 'wishes' };
        table = wishTable;
        errors = wishErrors;
        activeCoverage = wishCoverage;
        source = 'wishes';
        filled = true;
      }
    }
    if (!filled || errors.length) {
      repaired = true;
      const repairedAi = repairRoster({ schedule: table, people, coverage, settings, calendar });
      const repairedAiErrors = validateRoster({
        schedule: repairedAi,
        people,
        coverage,
        settings,
        calendar,
      });
      // حلال حتمي بالكود: يعيد بناء الجدول بعدة ترتيبات ويصلحه ويختار الأنسب.
      const solved = solveRoster({ people, coverage, settings, calendar });
      const solvedErrors = validateRoster({ schedule: solved, people, coverage, settings, calendar });
      // جدول الـAI الفاضي (لما الطلب يفشل) لازم يتحسب مشاكله كاملة، وإلا بيتعادل مع
      // الجدول السليم ويتحفظ فاضي من غير أي مشاكل.
      const aiErrors = filled
        ? errors
        : validateRoster({ schedule: table, people, coverage, settings, calendar });
      const assigned = (option) =>
        Object.values(option.table || {}).reduce((sum, row) => sum + Object.keys(row || {}).length, 0);
      const options = [
        { table, errors: aiErrors, source, coverage: activeCoverage },
        { table: repairedAi, errors: repairedAiErrors, source: 'ai+repair', coverage },
        { table: solved, errors: solvedErrors, source: 'solver', coverage },
      ];
      if (wishCandidate) options.push(wishCandidate);
      // الأفضل: أقل أخطاء، وبعدها أقل أيام ناقصة نوع (زي يوم من غير نايت)، وبعدها أعلى رضا.
      const holesOf = (option) => {
        let holes = 0;
        calendar.forEach((item) => {
          const counts = emptyCounts(codes);
          let total = 0;
          people.forEach((person) => {
            const code = (option.table[person.id] || {})[String(item.day)];
            if (code && counts[code] !== undefined) {
              counts[code] += 1;
              total += 1;
            }
          });
          if (!total) return;
          codes.forEach((code) => {
            if (counts[code.key] < DAY_MIN_PER_CODE) holes += 1;
          });
        });
        return holes;
      };
      const scored = options.map((option) => {
        const map = satisfactionMap({ schedule: option.table, people, calendar });
        const values = Object.values(map) as number[];
        return {
          ...option,
          holes: holesOf(option),
          // قاعدة مهمة: مفيش حد ينزل تحت 50% — فالأقل رضا هو أول معيار بعد صحة الجدول.
          min: values.length ? Math.min(...values) : 0,
          avg: values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : 0,
          fairness: fairnessScore(map),
        };
      });
      scored.sort(
        (a, b) =>
          a.errors.length - b.errors.length ||
          a.holes - b.holes ||
          b.min - a.min ||
          b.fairness - a.fairness ||
          assigned(b) - assigned(a)
      );
      candidateInfo = scored.map((option) => ({
        source: option.source,
        errors: option.errors.length,
        min: option.min,
        avg: option.avg,
      }));
      console.log('roster candidates', JSON.stringify(candidateInfo));
      table = scored[0].table;
      errors = scored[0].errors;
      source = scored[0].source;
      activeCoverage = scored[0].coverage || coverage;
    }

    // تحسين الرضا الحقيقي بتبديلات محافظة على صحة الجدول.
    if (!errors.length) {
      const polished = improveWishes({
        schedule: table,
        people,
        coverage: activeCoverage,
        settings,
        calendar,
      });
      // في وضع التوزيع الحر عدد الأشخاص في اليوم حر، فالتغطية بتتحدد من الجدول نفسه
      // عشان التحسين يفضل مسموح يحرّك الشفتات لصالح الرغبات.
      const polishedCoverage =
        flex.mode === 'ai'
          ? coverageFromTable({ schedule: polished, people, settings, calendar })
          : activeCoverage;
      const polishedErrors = validateRoster({
        schedule: polished,
        people,
        coverage: polishedCoverage,
        settings,
        calendar,
      });
      if (!polishedErrors.length) {
        table = polished;
        activeCoverage = polishedCoverage;
      }
    }

    // أي نوع شفت ليه شخص واحد بس في اليوم يتظبط (أقل شئ 2 لكل نوع).
    if (errors.length) {
      const balanced = balanceDayTypes({
        schedule: table,
        people,
        coverage: activeCoverage,
        settings,
        calendar,
      });
      // في وضع التوزيع الحر التغطية بتتحدد من الجدول نفسه، فبنفحص على الجدول بعد التوازن.
      const balancedCoverage =
        flex.mode === 'ai'
          ? coverageFromTable({ schedule: balanced, people, settings, calendar })
          : activeCoverage;
      const balancedErrors = validateRoster({
        schedule: balanced,
        people,
        coverage: balancedCoverage,
        settings,
        calendar,
      });
      if (balancedErrors.length < errors.length) {
        table = balanced;
        errors = balancedErrors;
        activeCoverage = balancedCoverage;
      }
    }

    // في وضع التوزيع الحر: أي حد لسه ناقص شفت بنضيفه في يوم مسموح فيه مكان.
    if (errors.length && flex.mode === 'ai') {
      const topped = topUpShifts({
        schedule: table,
        people,
        coverage: activeCoverage,
        settings,
        calendar,
      });
      const toppedCoverage = coverageFromTable({ schedule: topped, people, settings, calendar });
      const toppedErrors = validateRoster({
        schedule: topped,
        people,
        coverage: toppedCoverage,
        settings,
        calendar,
      });
      if (toppedErrors.length < errors.length) {
        table = topped;
        errors = toppedErrors;
        activeCoverage = toppedCoverage;
      }
    }

    // في وضع التوزيع الحر: بنسد أي يوم طلع ناقص نوع (زي يوم من غير نايت) من غير ما نغيّر عدد شفتات حد.
    if (flex.mode === 'ai') {
      const holed = fillDayHoles({
        schedule: table,
        people,
        coverage: activeCoverage,
        settings,
        calendar,
      });
      const holedCoverage = coverageFromTable({ schedule: holed, people, settings, calendar });
      const holedErrors = validateRoster({
        schedule: holed,
        people,
        coverage: holedCoverage,
        settings,
        calendar,
      });
      if (holedErrors.length <= errors.length) {
        table = holed;
        errors = holedErrors;
        activeCoverage = holedCoverage;
      }
    }

    // ممنوع أي حد يخلص أقل من شفتاته: نكمّل الناقص، وبالسماح بيوم رابع في الأسبوع
    // لو مفيش طريقة تانية إنه يوصل لعدد شفتاته كامل.
    if (flex.mode === 'ai') {
      const perPerson = Number(settings.shifts_per_person) || 0;
      const short = people.some((person) => Object.keys(table[person.id] || {}).length < perPerson);
      if (short) {
        const forced = topUpShifts({
          schedule: table,
          people,
          coverage: activeCoverage,
          settings,
          calendar,
          relax: true,
        });
        const forcedCoverage = coverageFromTable({ schedule: forced, people, settings, calendar });
        const forcedErrors = validateRoster({
          schedule: forced,
          people,
          coverage: forcedCoverage,
          settings,
          calendar,
        });
        if (forcedErrors.length <= errors.length) {
          table = forced;
          errors = forcedErrors;
          activeCoverage = forcedCoverage;
        }
      }
    }

    // في وضع التوزيع بالذكاء الاصطناعي: الجدول اللي طلع هو الحقيقة، فنحفظ أعداد الأيام اللي
    // وزّعها عشان شاشات الجدول والاعتماد تتحقق على نفس الأرقام.
    if (flex.mode === 'ai') {
      const actual = {};
      calendar.forEach((item) => {
        const counts = emptyCounts(codes);
        people.forEach((person) => {
          const code = (table[person.id] || {})[String(item.day)];
          if (code && counts[code] !== undefined) counts[code] += 1;
        });
        actual[String(item.day)] = counts;
      });
      await services.RosterSettings.update(settingsRow.id, { coverage: actual });
    }

    const satisfaction = satisfactionMap({ schedule: table, people, settings, calendar });
    const overall = overallSatisfaction(satisfaction);

    await services.RosterSchedule.update(scheduleId, {
      schedule: table,
      satisfaction,
      overall_satisfaction: overall,
      generated_at: new Date().toISOString(),
      notes,
    });
    await audit(
      services,
      admin,
      'roster_generated',
      scheduleId,
      `محاولات ${attempts}${repaired ? ` + إصلاح (${source})` : ''} — رضا حقيقي ${overall}%`
    );

    return Response.json({
      schedule: table,
      satisfaction,
      overall,
      errors,
      notes,
      attempts,
      repaired,
      ai_error: aiError,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}