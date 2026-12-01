import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { cachedEntities } from '../../shared/cache.ts';
import { requireParticipant } from '../../shared/participantAuth.ts';
import { allDepartmentsFull, participantCapacity, sortReservations } from '../../shared/pollState.ts';

function asArray(result) {
  if (!result) return [];
  return Array.isArray(result) ? result : result.items || [];
}

const MIN_RETRY_GAP_MS = 1200;
const lastAttempts = new Map();

function tooFast(participantId, nowMs) {
  const previous = lastAttempts.get(participantId) || 0;
  if (nowMs - previous < MIN_RETRY_GAP_MS) return true;
  if (lastAttempts.size > 500) lastAttempts.clear();
  lastAttempts.set(participantId, nowMs);
  return false;
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const services = base44.asServiceRole.entities;

    const participant = await requireParticipant(services, body.token);
    if (!participant) {
      return Response.json(
        { ok: false, code: 'unauthorized', message: 'انتهت الجلسة، سجّل بياناتك من جديد.' },
        { status: 401 }
      );
    }

    const pollId = String(body.poll_id || '');
    const departmentId = String(body.department_id || '');
    if (!pollId || !departmentId) {
      return Response.json({ ok: false, code: 'invalid', message: 'طلب غير صالح.' }, { status: 400 });
    }

    const nowMs = Date.now();
    if (tooFast(participant.id, nowMs)) {
      return Response.json(
        { ok: false, code: 'too_fast', message: 'استنى لحظة قبل ما تحاول تاني.' },
        { status: 429 }
      );
    }

    // The poll and its departments change rarely, so caching them keeps a burst
    // of voters from each paying for the same reads.
    const reads = cachedEntities(services, 30000, ['Poll', 'Department']);
    const poll = await reads.Poll
      .get(pollId)
      .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    if (!poll || poll.status === 'draft') {
      return Response.json(
        { ok: false, code: 'no_poll', message: 'مفيش تصويت متاح حاليًا.' },
        { status: 400 }
      );
    }

    // Every poll belongs to one group: only that group's participants vote in it.
    const pollGroup = String(poll.group || '');
    if (pollGroup && String(participant.group || '') !== pollGroup) {
      return Response.json(
        { ok: false, code: 'private_poll', message: 'التصويت ده خاص بمجموعة تانية.' },
        { status: 403 }
      );
    }

    const departments = asArray(await reads.Department.filter({ poll_id: pollId }, { limit: 100 }));
    const department = departments.find((d) => d.id === departmentId);
    if (!department) {
      return Response.json({ ok: false, code: 'invalid', message: 'القسم غير موجود.' }, { status: 400 });
    }

    const start = Date.parse(poll.start_at);
    const end = Date.parse(poll.end_at);
    if (poll.status === 'closed' || poll.completed_at) {
      return Response.json(
        { ok: false, code: 'closed', message: 'انتهى وقت التصويت.' },
        { status: 400 }
      );
    }
    if (Number.isFinite(end) && nowMs >= end) {
      return Response.json(
        { ok: false, code: 'closed', message: 'انتهى وقت التصويت.' },
        { status: 400 }
      );
    }
    if (Number.isFinite(start) && nowMs < start) {
      return Response.json(
        { ok: false, code: 'not_started', message: 'التصويت لم يبدأ بعد.' },
        { status: 400 }
      );
    }

    // A participant who already holds a seat may move it to another department:
    // the same row moves, so the new department's queue sets the rank and the old
    // seat is released in the same step. The change time is kept on the row.
    const mineRows = asArray(
      await services.Reservation.filter(
        { poll_id: pollId, participant_id: participant.id },
        { limit: 5 }
      )
    );
    const existing = mineRows[0];
    if (existing) {
      if (existing.department_id === department.id) {
        return Response.json({
          ok: false,
          code: 'already_reserved',
          department_name: department.name,
          message: `أنت حجزت بالفعل قسم ${department.name}.`,
        });
      }

      const changedAt = new Date();
      await services.Reservation.update(existing.id, {
        department_id: department.id,
        reserved_at: changedAt.toISOString(),
        reserved_at_ms: changedAt.getTime(),
        changed_at: changedAt.toISOString(),
        changed_at_ms: changedAt.getTime(),
        sequence: 0,
      });

      const after = sortReservations(
        asArray(await services.Reservation.filter({ poll_id: pollId }, { limit: 300 }))
      );
      const rows = after.filter((r) => r.department_id === department.id);
      const participantRows = rows.filter((r) => r.is_admin !== true);
      const myIndex = participantRows.findIndex((r) => r.id === existing.id);
      const adminSeats = rows.length - participantRows.length;
      if (myIndex === -1 || myIndex >= participantCapacity(department, adminSeats)) {
        await services.Reservation.update(existing.id, {
          department_id: existing.department_id,
          reserved_at: existing.reserved_at,
          reserved_at_ms: existing.reserved_at_ms,
          changed_at: existing.changed_at || '',
          changed_at_ms: existing.changed_at_ms || 0,
          sequence: existing.sequence || 0,
        });
        return Response.json(
          { ok: false, code: 'full', message: 'القسم اتملى، شوف غيره.' },
          { status: 409 }
        );
      }

      const changedSequence = after.findIndex((r) => r.id === existing.id) + 1;
      const allFull = allDepartmentsFull(departments, after);
      await services.Poll.update(pollId, {
        total_reserved: after.length,
        completed_at: allFull ? new Date().toISOString() : poll.completed_at || '',
      });

      return Response.json({
        ok: true,
        code: 'changed',
        department_name: department.name,
        sequence: changedSequence,
        changed_at: changedAt.toISOString(),
        completed: allFull,
        status: allFull ? 'completed' : 'active',
        message: `تم تغيير قسمك إلى ${department.name}.`,
      });
    }

    const reservedAt = new Date();
    const created = await services.Reservation.create({
      poll_id: pollId,
      department_id: department.id,
      participant_id: participant.id,
      reserved_at: reservedAt.toISOString(),
      reserved_at_ms: reservedAt.getTime(),
      sequence: 0,
    });

    // One fresh read settles everything after the insert: a repeated booking,
    // the seat limit (hidden admin seats included) and the queue rank. Because
    // it runs after the insert, two people racing for the last seat can never
    // both keep it — the late one deletes its own row.
    const reservations = sortReservations(
      asArray(await services.Reservation.filter({ poll_id: pollId }, { limit: 300 }))
    );

    const mine = reservations.filter((r) => r.participant_id === participant.id);
    if (mine.length > 1) {
      await services.Reservation.delete(created.id);
      const other = mine.find((r) => r.id !== created.id);
      const otherDept = other ? departments.find((d) => d.id === other.department_id) : null;
      return Response.json({
        ok: false,
        code: 'already_reserved',
        department_name: otherDept ? otherDept.name : '',
        message: `أنت حجزت بالفعل قسم ${otherDept ? otherDept.name : ''}.`,
      });
    }

    const deptRows = reservations.filter((r) => r.department_id === department.id);
    const participantRows = deptRows.filter((r) => r.is_admin !== true);
    const myIndex = participantRows.findIndex((r) => r.id === created.id);
    const adminSeats = deptRows.length - participantRows.length;
    if (myIndex === -1 || myIndex >= participantCapacity(department, adminSeats)) {
      await services.Reservation.delete(created.id);
      return Response.json(
        { ok: false, code: 'full', message: 'القسم اتملى، شوف غيره.' },
        { status: 409 }
      );
    }

    const sequence = reservations.findIndex((r) => r.id === created.id) + 1;
    const finished = allDepartmentsFull(departments, reservations);
    await services.Poll.update(pollId, {
      total_reserved: reservations.length,
      completed_at: finished ? new Date().toISOString() : poll.completed_at || '',
    });

    return Response.json({
      ok: true,
      code: 'reserved',
      department_name: department.name,
      sequence,
      reserved_at: created.reserved_at,
      completed: finished,
      status: finished ? 'completed' : 'active',
      message: finished ? 'تم الانتهاء من التصويت.' : 'تم حجز قسمك بنجاح!',
    });
  } catch (error) {
    return Response.json({ ok: false, code: 'error', message: error.message }, { status: 500 });
  }
}