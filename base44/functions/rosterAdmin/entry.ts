import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { adminGroup, audit, requireAdmin } from '../../shared/adminAuth.ts';
import {
  DEFAULT_CODES,
  DEFAULT_MAX_PER_CODE,
  buildCalendar,
  buildCoverage,
  cleanFlex,
  codesOf,
  feasibility,
  overallSatisfaction,
  satisfactionMap,
  suggestCoverage,
  validateRoster,
} from '../../shared/roster.ts';

const TRASH_DAYS = 30;
const TRASH_MS = TRASH_DAYS * 24 * 60 * 60 * 1000;

function asArray(result) {
  if (!result) return [];
  return Array.isArray(result) ? result : result.items || [];
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function cleanCounts(raw, codes) {
  const out = {};
  codes.forEach((code) => {
    const value = raw && raw[code.key];
    out[code.key] = clamp(Number(value) || 0, 0, 60);
  });
  return out;
}

function cleanHolidays(raw, codes) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && /^\d{4}-\d{2}-\d{2}$/.test(String(item.date || '')))
    .slice(0, 60)
    .map((item) => ({
      date: String(item.date),
      effect: ['none', 'reduced', 'normal'].includes(item.effect) ? item.effect : 'none',
      coverage: cleanCounts(item.coverage, codes),
    }));
}

function cleanSigners(raw) {
  const keys = ['supervisor', 'nursing_director', 'academic_coordinator', 'vice_dean', 'hospital_manager'];
  const out = {};
  keys.forEach((key) => {
    out[key] = String((raw && raw[key]) || '').slice(0, 80);
  });
  return out;
}

function cleanSettings(raw, group, calendar) {
  const codes = codesOf(raw);
  const settings = {
    group,
    codes,
    days_count: clamp(Number(raw && raw.days_count) || calendar.length, 1, calendar.length),
    shifts_per_person: clamp(Number(raw && raw.shifts_per_person) || 12, 1, 31),
    max_consecutive: clamp(Number(raw && raw.max_consecutive) || 3, 1, 31),
    max_per_code: clamp(Number(raw && raw.max_per_code) || DEFAULT_MAX_PER_CODE, 1, 31),
    rest_after_night: !(raw && raw.rest_after_night === false),
    weekend_days:
      raw && Array.isArray(raw.weekend_days)
        ? raw.weekend_days.map(Number).filter((day) => day >= 0 && day <= 6)
        : [5],
    weekend_effect:
      raw && ['none', 'reduced', 'normal'].includes(raw.weekend_effect)
        ? raw.weekend_effect
        : 'none',
    weekend_coverage: cleanCounts(raw && raw.weekend_coverage, codes),
    default_coverage: cleanCounts(raw && raw.default_coverage, codes),
    holidays: cleanHolidays(raw && raw.holidays, codes),
    signers: cleanSigners(raw && raw.signers),
    wish_target: clamp(Number(raw && raw.wish_target) || 75, 0, 100),
    flexibility: cleanFlex(raw && raw.flexibility),
  };
  settings.coverage =
    raw && raw.coverage
      ? Object.fromEntries(
          calendar.map((item) => [
            String(item.day),
            cleanCounts((raw.coverage || {})[String(item.day)], codes),
          ])
        )
      : buildCoverage(settings, calendar);
  return settings;
}

function defaultSettings(scheduleId, group, calendar) {
  const base = {
    schedule_id: scheduleId,
    group,
    codes: DEFAULT_CODES,
    shifts_per_person: 12,
    max_consecutive: 3,
    max_per_code: DEFAULT_MAX_PER_CODE,
    rest_after_night: true,
    weekend_days: [5],
    weekend_effect: 'none',
    weekend_coverage: {},
    default_coverage: { L: 2, N: 2 },
    holidays: [],
    signers: {},
    wish_target: 75,
    flexibility: { mode: 'fixed', delta: 1, days_limit: 1, days: [], count: 0 },
  };
  return { ...base, coverage: buildCoverage(base, calendar) };
}

function wishesOf(person, wishes) {
  const mine = wishes.filter((wish) => wish.person_id === person.id);
  const pick = (kind) =>
    mine
      .filter((wish) => wish.kind === kind)
      .flatMap((wish) => (Array.isArray(wish.dates) ? wish.dates : []))
      .filter(Boolean);
  return {
    ...person,
    leave_dates: pick('leave'),
    avoid_dates: pick('avoid'),
    prefer_dates: pick('prefer'),
  };
}

async function loadSchedule(services, id) {
  return services.RosterSchedule.get(id).catch((error) =>
    error.status === 404 ? null : Promise.reject(error)
  );
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const services = base44.asServiceRole.entities;
    const admin = await requireAdmin(services, body.token);
    if (!admin) return Response.json({ error: 'الجلسة انتهت، سجّل دخول من جديد.' }, { status: 401 });
    const group = adminGroup(admin);
    const action = body.action;

    if (action === 'list') {
      const rows = asArray(await services.RosterSchedule.filter({ group }, { limit: 200 }));
      const items = rows
        .filter((row) => !row.deleted_at)
        .sort((a, b) => b.year - a.year || b.month - a.month)
        .map((row) => ({
          id: row.id,
          group: row.group,
          month: row.month,
          year: row.year,
          department: row.department || '',
          status: row.status || 'draft',
          overall_satisfaction: row.overall_satisfaction || 0,
          created_date: row.created_date,
        }));
      return Response.json({ schedules: items });
    }

    if (action === 'trash') {
      const rows = asArray(await services.RosterSchedule.filter({ group }, { limit: 200 }));
      const deleted = rows.filter((row) => row.deleted_at);
      const expired = deleted.filter((row) => Date.now() - Date.parse(row.deleted_at) > TRASH_MS);
      for (const row of expired) {
        await Promise.allSettled([
          services.RosterSettings.deleteMany({ schedule_id: row.id }),
          services.RosterPerson.deleteMany({ schedule_id: row.id }),
          services.RosterWish.deleteMany({ schedule_id: row.id }),
        ]);
        await services.RosterSchedule.delete(row.id);
      }
      return Response.json({
        schedules: deleted
          .filter((row) => !expired.includes(row))
          .map((row) => ({
            id: row.id,
            month: row.month,
            year: row.year,
            department: row.department || '',
            deleted_at: row.deleted_at,
          })),
        purge_days: TRASH_DAYS,
      });
    }

    if (action === 'create') {
      const month = clamp(Number(body.month) || new Date().getMonth() + 1, 1, 12);
      const year = clamp(Number(body.year) || new Date().getFullYear(), 2020, 2100);
      const calendar = buildCalendar(year, month);
      const schedule = await services.RosterSchedule.create({
        group,
        month,
        year,
        department: String(body.department || '').slice(0, 80),
        status: 'draft',
        schedule: {},
        satisfaction: {},
        overall_satisfaction: 0,
        locked_cells: [],
        admin_id: admin.id,
      });
      let settings = defaultSettings(schedule.id, group, calendar);
      let people = [];
      if (body.copy_from) {
        const source = await loadSchedule(services, body.copy_from);
        if (source && source.group === group) {
          const sourceSettings = asArray(
            await services.RosterSettings.filter({ schedule_id: source.id }, { limit: 1 })
          )[0];
          if (sourceSettings) {
            settings = cleanSettings({ ...sourceSettings, coverage: null }, group, calendar);
          }
          const sourcePeople = asArray(
            await services.RosterPerson.filter({ schedule_id: source.id }, { limit: 200 })
          );
          if (sourcePeople.length) {
            people = await services.RosterPerson.bulkCreate(
              sourcePeople.map((person) => ({
                schedule_id: schedule.id,
                participant_id: person.participant_id || '',
                name: person.name,
                priority: person.priority || 'normal',
                prev_satisfaction: person.prev_satisfaction || 0,
                preferred_shift: person.preferred_shift || '',
                note: person.note || '',
                order: person.order || 0,
                allow_extra_shifts: Boolean(person.allow_extra_shifts),
                is_expat: Boolean(person.is_expat),
              }))
            );
          }
        }
      }
      await services.RosterSettings.create({ ...settings, schedule_id: schedule.id });
      await audit(services, admin, 'roster_created', schedule.id, `جدول ${month}/${year}`);
      return Response.json({ schedule_id: schedule.id, people_count: asArray(people).length });
    }

    const scheduleId = String(body.schedule_id || '');
    if (!scheduleId) return Response.json({ error: 'الجدول غير محدد.' }, { status: 400 });
    const schedule = await loadSchedule(services, scheduleId);
    if (!schedule || schedule.group !== group) {
      return Response.json({ error: 'الجدول غير موجود.' }, { status: 404 });
    }
    const settingsRow = asArray(
      await services.RosterSettings.filter({ schedule_id: scheduleId }, { limit: 1 })
    )[0];
    const calendar = buildCalendar(schedule.year, schedule.month, settingsRow && settingsRow.days_count);
    const settings = settingsRow
      ? { ...settingsRow, ...cleanSettings(settingsRow, group, calendar) }
      : defaultSettings(scheduleId, group, calendar);
    const personRows = asArray(
      await services.RosterPerson.filter({ schedule_id: scheduleId }, { limit: 200 })
    );
    const wishRows = asArray(
      await services.RosterWish.filter({ schedule_id: scheduleId }, { limit: 500 })
    );
    const people = personRows
      .sort((a, b) => (a.order || 0) - (b.order || 0))
      .map((person) => wishesOf(person, wishRows));
    const coverage = settings.coverage || buildCoverage(settings, calendar);

    if (action === 'get') {
      return Response.json({
        schedule,
        settings,
        people,
        calendar,
        coverage,
        feasibility: feasibility(coverage, people.length, settings),
      });
    }

    if (action === 'saveSettings') {
      const requestedDays = Number((body.settings || {}).days_count) || 0;
      const nextCalendar = requestedDays
        ? buildCalendar(schedule.year, schedule.month, requestedDays)
        : calendar;
      const next = cleanSettings(body.settings || {}, group, nextCalendar);
      const payload = { ...next, schedule_id: scheduleId };
      if (settingsRow) await services.RosterSettings.update(settingsRow.id, payload);
      else await services.RosterSettings.create(payload);
      await audit(services, admin, 'roster_settings_saved', scheduleId, `جدول ${schedule.month}/${schedule.year}`);
      return Response.json({ settings: payload, coverage: next.coverage });
    }

    if (action === 'suggest') {
      const next = suggestCoverage(coverage, settings, feasibility(coverage, people.length, settings).required);
      const nextFeasibility = feasibility(next, people.length, settings);
      if (settingsRow) await services.RosterSettings.update(settingsRow.id, { coverage: next });
      await audit(services, admin, 'roster_coverage_suggested', scheduleId, 'اقتراح توزيع تلقائي');
      return Response.json({ coverage: next, feasibility: nextFeasibility });
    }

    if (action === 'savePeople') {
      const incoming = Array.isArray(body.people) ? body.people.slice(0, 200) : [];
      const keptIds = [];
      for (let index = 0; index < incoming.length; index += 1) {
        const person = incoming[index] || {};
        const name = String(person.name || '').trim().slice(0, 80);
        if (!name) continue;
        const payload = {
          schedule_id: scheduleId,
          participant_id: String(person.participant_id || ''),
          name,
          priority: person.priority === 'high' ? 'high' : 'normal',
          prev_satisfaction: clamp(Number(person.prev_satisfaction) || 0, 0, 100),
          preferred_shift: String(person.preferred_shift || '').slice(0, 4),
          note: String(person.note || '').slice(0, 500),
          order: index,
          allow_extra_shifts: Boolean(person.allow_extra_shifts),
          is_expat: Boolean(person.is_expat),
        };
        if (person.id) {
          await services.RosterPerson.update(person.id, payload);
          keptIds.push(person.id);
        } else {
          const created = await services.RosterPerson.create(payload);
          keptIds.push(created.id);
        }
      }
      const removed = personRows.filter((person) => !keptIds.includes(person.id));
      if (removed.length) {
        await services.RosterPerson.deleteMany({ id: { $in: removed.map((p) => p.id) } });
      }
      await services.RosterWish.deleteMany({ schedule_id: scheduleId });
      const wishes = [];
      const byName = {};
      incoming.forEach((person, index) => {
        byName[person.name] = keptIds[index];
      });
      keptIds.forEach((id, index) => {
        const person = incoming[index] || {};
        const push = (kind, dates) => {
          const clean = (Array.isArray(dates) ? dates : []).filter((date) =>
            /^\d{4}-\d{2}-\d{2}$/.test(String(date))
          );
          if (clean.length) {
            wishes.push({ schedule_id: scheduleId, person_id: id, person_name: person.name, kind, dates: clean });
          }
        };
        push('leave', person.leave_dates);
        push('avoid', person.avoid_dates);
        push('prefer', person.prefer_dates);
      });
      if (wishes.length) await services.RosterWish.bulkCreate(wishes);
      await audit(services, admin, 'roster_people_saved', scheduleId, `${keptIds.length} شخص`);
      return Response.json({ people: keptIds.length });
    }

    if (action === 'saveSchedule') {
      if (schedule.status === 'approved') {
        return Response.json(
          { error: 'الجدول معتمد ومقفول. رجّعه لمسودة الأول لو محتاج تعدّل.' },
          { status: 400 }
        );
      }
      const table = body.schedule && typeof body.schedule === 'object' ? body.schedule : {};
      const cleanTable = {};
      people.forEach((person) => {
        const row = table[person.id] || {};
        const codes = codesOf(settings).map((code) => code.key);
        const clean = {};
        calendar.forEach((item) => {
          const code = row[String(item.day)];
          if (code && codes.includes(code)) clean[String(item.day)] = code;
        });
        cleanTable[person.id] = clean;
      });
      const satisfaction = satisfactionMap({ schedule: cleanTable, people, settings, calendar });
      const locked = Array.isArray(body.locked_cells) ? body.locked_cells.slice(0, 4000) : [];
      await services.RosterSchedule.update(scheduleId, {
        schedule: cleanTable,
        satisfaction,
        overall_satisfaction: overallSatisfaction(satisfaction),
        locked_cells: locked,
      });
      await audit(services, admin, 'roster_schedule_saved', scheduleId, 'حفظ تعديلات يدوية');
      return Response.json({
        schedule: cleanTable,
        satisfaction,
        overall: overallSatisfaction(satisfaction),
        errors: validateRoster({ schedule: cleanTable, people, coverage, settings, calendar }),
      });
    }

    if (action === 'parseWishes') {
      const text = String(body.text || '').slice(0, 4000);
      if (!text.trim()) return Response.json({ error: 'اكتب الرغبات الأول.' }, { status: 400 });
      const names = people.map((person) => person.name).join('، ');
      const answer = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt: `أنت بتحوّل رغبات نوبتجيات مكتوبة بالعربي الحر لبيانات منظمة.
الأشخاص المسجلين: ${names || 'لا يوجد'}.
شهر الجدول ${schedule.month}/${schedule.year} وعدد أيامه ${calendar.length}.
النص:
"""${text}"""
القواعد: التواريخ تكون بالشكل YYYY-MM-DD داخل نفس الشهر لو مفيش سنة مذكورة. "إجازة" أو "لا أستطيع" أو "مسافر" أو "ممنوع" = leave. "أفضّل" أو "عايز" = prefer. "مش بحب" أو "بلاش" أو "أتجنب" = avoid. الشفت المفضل من الرموز: ${codesOf(settings)
          .map((code) => code.key)
          .join('، ')}. أي صيغة تربط اليوم بالشفت — زي L1 أو N15 أو م3 أو س20 أو 1-L أو 1-N أو «١ لونج» أو «٣ نايت» — معناها الرمز المذكور (L أو لونج = صباحي، N أو نايت = ليلي) في يوم الشهر ده: سيبها زي ما هي بالحرف في note، وضيف اليوم في prefer_dates، ومتحددش preferred_shift من الرموز المرتبطة بأيام. لو الشخص مش موجود في القائمة استخدم الاسم زي ما هو مكتوب. متضفش أي شخص مش مذكور في النص. متخترعش تواريخ أو ملاحظات مش مذكورة. أخرج JSON فقط.`,
        response_json_schema: {
          type: 'object',
          properties: {
            people: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  leave_dates: { type: 'array', items: { type: 'string' } },
                  prefer_dates: { type: 'array', items: { type: 'string' } },
                  avoid_dates: { type: 'array', items: { type: 'string' } },
                  preferred_shift: { type: 'string' },
                  note: { type: 'string' },
                },
                required: ['name'],
              },
            },
          },
          required: ['people'],
        },
      });
      let parsed = answer;
      if (typeof parsed === 'string') {
        try {
          parsed = JSON.parse(parsed);
        } catch (parseError) {
          parsed = {};
        }
      }
      return Response.json({ people: asArray(parsed && parsed.people).slice(0, 100) });
    }

    if (action === 'validate') {
      const table = body.schedule && typeof body.schedule === 'object' ? body.schedule : schedule.schedule || {};
      const satisfaction = satisfactionMap({ schedule: table, people, settings, calendar });
      return Response.json({
        errors: validateRoster({ schedule: table, people, coverage, settings, calendar }),
        satisfaction,
        overall: overallSatisfaction(satisfaction),
      });
    }

    if (action === 'setStatus') {
      const status = body.status === 'approved' ? 'approved' : 'draft';
      if (status === 'approved') {
        const errors = validateRoster({
          schedule: schedule.schedule || {},
          people,
          coverage,
          settings,
          calendar,
        });
        if (errors.length) {
          return Response.json(
            { error: `الجدول فيه ${errors.length} مشكلة، صلّحها قبل الاعتماد.`, errors },
            { status: 400 }
          );
        }
      }
      await services.RosterSchedule.update(scheduleId, {
        status,
        approved_at: status === 'approved' ? new Date().toISOString() : '',
      });
      await audit(
        services,
        admin,
        status === 'approved' ? 'roster_approved' : 'roster_reopened',
        scheduleId,
        `جدول ${schedule.month}/${schedule.year}`
      );
      return Response.json({ status });
    }

    if (action === 'delete') {
      await services.RosterSchedule.update(scheduleId, {
        deleted_at: new Date().toISOString(),
        deleted_by: admin.username || '',
      });
      await audit(services, admin, 'roster_deleted', scheduleId, `جدول ${schedule.month}/${schedule.year}`);
      return Response.json({ deleted: true });
    }

    if (action === 'restore') {
      await services.RosterSchedule.update(scheduleId, { deleted_at: '', deleted_by: '' });
      await audit(services, admin, 'roster_restored', scheduleId, `جدول ${schedule.month}/${schedule.year}`);
      return Response.json({ restored: true });
    }

    if (action === 'purge') {
      if (!schedule.deleted_at) {
        return Response.json({ error: 'الجدول لازم يكون في سلة المحذوفات الأول.' }, { status: 400 });
      }
      await Promise.all([
        services.RosterSettings.deleteMany({ schedule_id: scheduleId }),
        services.RosterPerson.deleteMany({ schedule_id: scheduleId }),
        services.RosterWish.deleteMany({ schedule_id: scheduleId }),
      ]);
      await services.RosterSchedule.delete(scheduleId);
      await audit(
        services,
        admin,
        'roster_purged',
        scheduleId,
        `جدول ${schedule.month}/${schedule.year}`
      );
      return Response.json({ purged: true });
    }

    if (action === 'logExport') {
      await audit(services, admin, 'roster_exported', scheduleId, String(body.format || ''));
      return Response.json({ logged: true });
    }

    return Response.json({ error: 'طلب غير معروف.' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}