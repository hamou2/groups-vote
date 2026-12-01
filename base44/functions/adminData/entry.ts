import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { adminGroup, audit, requireAdmin } from '../../shared/adminAuth.ts';
import { randomGroupCode } from '../../shared/crypto.ts';
import { loadPollDetail, pickCurrentPoll } from '../../shared/pollState.ts';

// Deleted accounts wait in the trash this long before they are purged for good.
const TRASH_DAYS = 30;
const TRASH_TTL_MS = TRASH_DAYS * 24 * 60 * 60 * 1000;

function asArray(result) {
  if (!result) return [];
  return Array.isArray(result) ? result : result.items || [];
}

function normalizeName(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

async function activeParticipantsCount(services) {
  const total = await services.Participant.count();
  const trashed = await services.Participant.count({ deleted_at: { $gt: '' } });
  return Math.max(0, total - trashed);
}

// Final removal: profile, signed-in devices and every seat it still holds.
async function purgeParticipant(services, participantId) {
  const reservations = asArray(
    await services.Reservation.filter({ participant_id: participantId }, { limit: 500 })
  );
  await Promise.allSettled(reservations.map((r) => services.Reservation.delete(r.id)));
  const sessions = asArray(
    await services.ParticipantSession.filter({ participant_id: participantId }, { limit: 50 })
  );
  await Promise.allSettled(sessions.map((s) => services.ParticipantSession.delete(s.id)));
  await services.Participant.delete(participantId);
}

function csvCell(value) {
  const text = String(value === undefined || value === null ? '' : value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const services = base44.asServiceRole.entities;
    const nowMs = Date.now();

    const admin = await requireAdmin(services, body.token);
    if (!admin) return Response.json({ error: 'غير مصرح.' }, { status: 401 });

    if (body.action === 'dashboard') {
      const polls = asArray(await services.Poll.filter({}, { sort: '-start_at', limit: 50 }));
      const participantsCount = await activeParticipantsCount(services);
      const groupSettings = asArray(
        await services.GroupSetting.filter({ group: adminGroup(admin) }, { limit: 1 })
      )[0];
      const published = polls.filter((p) => p.status !== 'draft');
      const chosen = pickCurrentPoll(published, nowMs);
      const current = chosen ? await loadPollDetail(services, chosen, { nowMs, adminView: true }) : null;

      const recentRaw = asArray(
        await services.Reservation.filter({}, { sort: '-reserved_at_ms', limit: 10 })
      );
      const recentIds = Array.from(new Set(recentRaw.map((r) => r.participant_id)));
      const people = recentIds.length
        ? asArray(await services.Participant.filter({ id: { $in: recentIds } }, { limit: 50 }))
        : [];
      const peopleMap = {};
      people.forEach((p) => {
        peopleMap[p.id] = p;
      });
      const deptIds = Array.from(new Set(recentRaw.map((r) => r.department_id)));
      const deps = deptIds.length
        ? asArray(await services.Department.filter({ id: { $in: deptIds } }, { limit: 50 }))
        : [];
      const depsMap = {};
      deps.forEach((d) => {
        depsMap[d.id] = d.name;
      });
      const pollsMap = {};
      polls.forEach((p) => {
        pollsMap[p.id] = p.title;
      });

      return Response.json({
        participants_count: participantsCount,
        polls_count: polls.length,
        group: adminGroup(admin),
        registration_open: !(groupSettings && groupSettings.registration_open === false),
        join_code: groupSettings ? groupSettings.join_code || '' : '',
        current,
        recent: recentRaw.map((r) => ({
          id: r.id,
          name: r.is_admin ? r.admin_label || 'المسؤول' : peopleMap[r.participant_id]?.full_name || 'مشارك',
          gender: r.is_admin ? 'male' : peopleMap[r.participant_id]?.gender || 'male',
          photo_url: r.is_admin ? '' : peopleMap[r.participant_id]?.photo_url || '',
          is_admin: r.is_admin === true,
          department: depsMap[r.department_id] || '—',
          poll_title: pollsMap[r.poll_id] || '—',
          reserved_at: r.reserved_at,
        })),
      });
    }

    if (body.action === 'participants') {
      const people = asArray(
        await services.Participant.filter({}, { sort: '-created_date', limit: 200 })
      ).filter((p) => !p.deleted_at);
      const reservations = asArray(await services.Reservation.filter({}, { limit: 300 }));
      const polls = asArray(await services.Poll.filter({}, { limit: 50 }));
      const deps = asArray(await services.Department.filter({}, { limit: 300 }));
      const pollTitle = {};
      polls.forEach((p) => {
        pollTitle[p.id] = p.title;
      });
      const deptName = {};
      deps.forEach((d) => {
        deptName[d.id] = d.name;
      });
      return Response.json({
        participants: people.map((p) => ({
          id: p.id,
          full_name: p.full_name,
          group: p.group || '',
          gender: p.gender,
          photo_url: p.photo_url || '',
          personal_code: p.personal_code || '',
          created_date: p.created_date,
          last_seen_at: p.last_seen_at || '',
          reservations: reservations
            .filter((r) => r.participant_id === p.id)
            .map((r) => ({
              poll_title: pollTitle[r.poll_id] || '—',
              department_name: deptName[r.department_id] || '—',
              reserved_at: r.reserved_at,
            })),
        })),
      });
    }

    if (body.action === 'deleteParticipant') {
      const participantId = String(body.participant_id || '');
      if (!participantId) return Response.json({ error: 'المشارك غير محدد.' }, { status: 400 });
      const participant = await services.Participant
        .get(participantId)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!participant) return Response.json({ error: 'المشارك غير موجود.' }, { status: 404 });

      if (participant.deleted_at) {
        return Response.json({ error: 'الحساب محذوف بالفعل.' }, { status: 400 });
      }

      // Signing the account out always happens; removing the seats it held is a
      // separate choice the admin makes in the confirmation dialog.
      const removeReservations = body.remove_reservations !== false;
      let removedReservations = 0;
      if (removeReservations) {
        const reservations = asArray(
          await services.Reservation.filter({ participant_id: participantId }, { limit: 500 })
        );
        await Promise.allSettled(reservations.map((r) => services.Reservation.delete(r.id)));
        removedReservations = reservations.length;
      }

      const sessions = asArray(
        await services.ParticipantSession.filter({ participant_id: participantId }, { limit: 50 })
      );
      await Promise.allSettled(sessions.map((s) => services.ParticipantSession.delete(s.id)));

      // A soft delete: the account moves to the trash for 30 days, so the admin
      // can undo it with the profile (and its seats) intact.
      await services.Participant.update(participantId, {
        deleted_at: new Date().toISOString(),
        deleted_by: admin.username || '',
      });
      await audit(
        services,
        admin,
        'participant_deleted',
        participantId,
        `نقل مشارك لسلة المحذوفات: ${participant.full_name}${
          removeReservations ? ` — مع ${removedReservations} حجز` : ' — الحجوزات اتحفظت'
        }`
      );
      return Response.json({ deleted: true, removed_reservations: removedReservations });
    }

    if (body.action === 'trash') {
      const people = asArray(await services.Participant.filter({}, { limit: 500 }));
      const deleted = people
        .filter((p) => p.deleted_at)
        .sort((a, b) => Date.parse(b.deleted_at) - Date.parse(a.deleted_at));
      const expired = deleted.filter((p) => nowMs - Date.parse(p.deleted_at) > TRASH_TTL_MS);
      for (const person of expired) {
        await purgeParticipant(services, person.id);
      }
      const rows = deleted
        .filter((p) => !expired.some((e) => e.id === p.id))
        .map((p) => ({
          id: p.id,
          full_name: p.full_name,
          group: p.group || '',
          gender: p.gender,
          photo_url: p.photo_url || '',
          deleted_at: p.deleted_at,
          days_left: Math.max(
            0,
            TRASH_DAYS - Math.floor((nowMs - Date.parse(p.deleted_at)) / (24 * 60 * 60 * 1000))
          ),
        }));
      return Response.json({ participants: rows, purge_days: TRASH_DAYS });
    }

    if (body.action === 'restoreParticipant') {
      const participantId = String(body.participant_id || '');
      if (!participantId) return Response.json({ error: 'المشارك غير محدد.' }, { status: 400 });
      const participant = await services.Participant
        .get(participantId)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!participant) {
        return Response.json({ error: 'الحساب مش موجود، يمكن اتحذف نهائيًا.' }, { status: 404 });
      }
      if (!participant.deleted_at) return Response.json({ restored: true });

      // Someone may have registered with the same name after the deletion.
      const wanted = normalizeName(participant.full_name);
      const people = asArray(await services.Participant.filter({}, { limit: 500 }));
      const clash = people.find(
        (p) => p.id !== participantId && !p.deleted_at && normalizeName(p.full_name) === wanted
      );
      if (clash) {
        return Response.json(
          { error: 'في حساب تاني اتسجل بنفس الاسم بعد الحذف، احذفه أو غيّر اسمه الأول.' },
          { status: 409 }
        );
      }

      await services.Participant.update(participantId, { deleted_at: '', deleted_by: '' });
      await audit(
        services,
        admin,
        'participant_restored',
        participantId,
        `استرجاع مشارك من السلة: ${participant.full_name}`
      );
      return Response.json({ restored: true });
    }

    if (body.action === 'groupCode') {
      const group = adminGroup(admin);
      if (!group) return Response.json({ error: 'حسابك مش مربوط بجروب.' }, { status: 400 });
      const rows = asArray(await services.GroupSetting.filter({ group }, { limit: 1 }));
      const regenerate = body.regenerate === true;
      if (rows[0] && rows[0].join_code && !regenerate) {
        return Response.json({ group, join_code: rows[0].join_code });
      }
      const joinCode = `${group}-${randomGroupCode()}`;
      if (rows[0]) {
        await services.GroupSetting.update(rows[0].id, { group, join_code: joinCode });
      } else {
        await services.GroupSetting.create({ group, join_code: joinCode, registration_open: true });
      }
      await audit(services, admin, 'join_code_changed', group, `كود دخول جروب ${group}: ${joinCode}`);
      return Response.json({ group, join_code: joinCode });
    }

    if (body.action === 'pollDetail') {
      const poll = await services.Poll
        .get(String(body.poll_id || ''))
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!poll) return Response.json({ error: 'التصويت غير موجود.' }, { status: 404 });
      const detail = await loadPollDetail(services, poll, { nowMs, adminView: true });
      return Response.json({ poll: detail });
    }

    if (body.action === 'export') {
      const poll = await services.Poll
        .get(String(body.poll_id || ''))
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!poll) return Response.json({ error: 'التصويت غير موجود.' }, { status: 404 });
      const detail = await loadPollDetail(services, poll, { nowMs, adminView: true });

      const lines = [
        ['القسم', 'الترتيب', 'الاسم بالكامل', 'النوع', 'وقت الحجز', 'ترتيب الحجز (ms)'].join(','),
      ];
      detail.departments.forEach((dep) => {
        if (!dep.reservations.length) {
          lines.push([csvCell(dep.name), '', '', '', '', ''].join(','));
        }
        dep.reservations.forEach((r) => {
          lines.push(
            [
              csvCell(dep.name),
              r.rank,
              csvCell(r.name),
              r.gender === 'female' ? 'أنثى' : 'ذكر',
              csvCell(r.reserved_at),
              csvCell(new Date(r.reserved_at).getTime()),
            ].join(',')
          );
        });
      });

      return Response.json({
        filename: `group-3b-results-${detail.year}-${String(detail.month).padStart(2, '0')}.csv`,
        csv: lines.join('\n'),
      });
    }

    if (body.action === 'setRegistration') {
      const group = adminGroup(admin);
      const open = body.open === true;
      const rows = asArray(await services.GroupSetting.filter({ group }, { limit: 1 }));
      const payload = {
        group,
        registration_open: open,
        closed_at: open ? '' : new Date().toISOString(),
        closed_by: open ? '' : admin.username || '',
      };
      if (rows[0]) await services.GroupSetting.update(rows[0].id, payload);
      else await services.GroupSetting.create(payload);
      await audit(
        services,
        admin,
        open ? 'registration_opened' : 'registration_closed',
        group,
        open ? `فتح التسجيل لجروب ${group}` : `قفل التسجيل لجروب ${group}`
      );
      return Response.json({ ok: true, group, registration_open: open });
    }

    return Response.json({ error: 'طلب غير معروف.' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}