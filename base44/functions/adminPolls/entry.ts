import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { adminGroup, audit, requireAdmin } from '../../shared/adminAuth.ts';
import { allDepartmentsFull, lightStatus, loadPollDetail } from '../../shared/pollState.ts';

function asArray(result) {
  if (!result) return [];
  return Array.isArray(result) ? result : result.items || [];
}

function parsePollValues(raw) {
  const title = String(raw.title || '').trim();
  if (title.length < 3 || title.length > 120) {
    return { error: 'عنوان التصويت مطلوب (3 أحرف على الأقل).' };
  }
  const month = Number(raw.month);
  if (!Number.isInteger(month) || month < 1 || month > 12) return { error: 'الشهر غير صحيح.' };
  const year = Number(raw.year);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return { error: 'السنة غير صحيحة.' };
  const startMs = Date.parse(raw.start_at);
  const endMs = Date.parse(raw.end_at);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
    return { error: 'مواعيد بداية ونهاية التصويت مطلوبة.' };
  }
  if (endMs <= startMs) return { error: 'وقت النهاية لازم يكون بعد وقت البداية.' };
  return {
    values: {
      title,
      month,
      year,
      start_at: new Date(startMs).toISOString(),
      end_at: new Date(endMs).toISOString(),
      timezone: String(raw.timezone || 'Africa/Cairo').trim().slice(0, 64) || 'Africa/Cairo',
      status: raw.status === 'scheduled' ? 'scheduled' : 'draft',
      visibility: raw.visibility === 'private' ? 'private' : 'public',
      results_public: raw.results_public !== false,
      capacities_visible: raw.capacities_visible !== false,
      instructions: String(raw.instructions || '').trim().slice(0, 2000),
    },
  };
}

function parseDepartments(raw) {
  if (!Array.isArray(raw) || raw.length === 0) return { error: 'أضف قسم واحد على الأقل.' };
  if (raw.length > 15) return { error: 'الحد الأقصى 15 قسم في التصويت الواحد.' };
  const departments = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i] || {};
    const name = String(item.name || '').trim();
    if (name.length < 2) return { error: `اسم القسم رقم ${i + 1} مطلوب.` };
    if (name.length > 60) return { error: `اسم القسم رقم ${i + 1} طويل جدًا.` };
    const capacity = Number(item.capacity);
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 500) {
      return { error: `سعة «${name}» لازم تكون رقم صحيح بين 1 و 500.` };
    }
    departments.push({
      id: typeof item.id === 'string' && item.id ? item.id : '',
      name,
      description: String(item.description || '').trim().slice(0, 300),
      icon: String(item.icon || '').trim().slice(0, 4),
      capacity,
      order: i,
    });
  }
  return { departments };
}

async function buildList(services, nowMs, admin) {
  const allPolls = asArray(await services.Poll.filter({}, { sort: '-start_at', limit: 50 }));
  // A private poll belongs to one group: other groups' admins never see it.
  const myGroup = adminGroup(admin);
  const polls = allPolls.filter(
    (p) => p.visibility !== 'private' || String(p.group || '') === myGroup
  );
  const departments = asArray(await services.Department.filter({}, { limit: 300 }));
  const departmentsByPoll = {};
  departments.forEach((d) => {
    if (!departmentsByPoll[d.poll_id]) departmentsByPoll[d.poll_id] = [];
    departmentsByPoll[d.poll_id].push(d);
  });
  const counts = await Promise.all(polls.map((p) => services.Reservation.count({ poll_id: p.id })));
  const adminSeats = asArray(
    await services.Reservation.filter({ is_admin: true }, { limit: 200 })
  );
  const departmentNames = {};
  departments.forEach((d) => {
    departmentNames[d.id] = d.name;
  });
  const seatByPoll = {};
  adminSeats.forEach((seat) => {
    const name = departmentNames[seat.department_id];
    if (name) seatByPoll[seat.poll_id] = name;
  });
  return polls.map((p, i) => ({
    id: p.id,
    title: p.title,
    month: Number(p.month) || 0,
    year: Number(p.year) || 0,
    start_at: p.start_at,
    end_at: p.end_at,
    timezone: p.timezone || 'Africa/Cairo',
    stored_status: p.status,
    status: lightStatus(p, nowMs),
    group: p.group || '',
    visibility: p.visibility === 'private' ? 'private' : 'public',
    results_public: Boolean(p.results_public),
    capacities_visible: Boolean(p.capacities_visible),
    instructions: p.instructions || '',
    total_capacity: Number(p.total_capacity) || 0,
    total_reserved: counts[i],
    departments_count: (departmentsByPoll[p.id] || []).length,
    admin_seat: seatByPoll[p.id] || '',
  }));
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const services = base44.asServiceRole.entities;
    const nowMs = Date.now();

    const admin = await requireAdmin(services, body.token);
    if (!admin) return Response.json({ error: 'غير مصرح.' }, { status: 401 });

    if (body.action === 'list') {
      return Response.json({ polls: await buildList(services, nowMs, admin) });
    }

    if (body.action === 'get') {
      const poll = await services.Poll
        .get(String(body.poll_id || ''))
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!poll) return Response.json({ error: 'التصويت غير موجود.' }, { status: 404 });
      const detail = await loadPollDetail(services, poll, { nowMs, adminView: true });
      return Response.json({ poll: detail });
    }

    if (body.action === 'save') {
      const raw = body.poll || {};
      const parsedPoll = parsePollValues(raw);
      if (parsedPoll.error) return Response.json({ error: parsedPoll.error }, { status: 400 });
      const parsedDepartments = parseDepartments(raw.departments);
      if (parsedDepartments.error) {
        return Response.json({ error: parsedDepartments.error }, { status: 400 });
      }

      const pollId = typeof raw.id === 'string' ? raw.id : '';
      let existingDeps = [];
      let existingReservations = [];
      if (pollId) {
        const existing = await services.Poll
          .get(pollId)
          .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
        if (!existing) return Response.json({ error: 'التصويت غير موجود.' }, { status: 404 });
        existingDeps = asArray(await services.Department.filter({ poll_id: pollId }, { limit: 100 }));
        existingReservations = asArray(
          await services.Reservation.filter({ poll_id: pollId }, { limit: 200 })
        );
      }

      const reservedByDept = {};
      existingReservations.forEach((r) => {
        reservedByDept[r.department_id] = (reservedByDept[r.department_id] || 0) + 1;
      });
      for (const dep of parsedDepartments.departments) {
        const reserved = reservedByDept[dep.id] || 0;
        if (reserved > dep.capacity) {
          return Response.json(
            { error: `لا يمكن تقليل سعة «${dep.name}» لأقل من ${reserved} محجوز.` },
            { status: 400 }
          );
        }
      }

      const totalCapacity = parsedDepartments.departments.reduce((sum, d) => sum + d.capacity, 0);
      const payload = { ...parsedPoll.values, total_capacity: totalCapacity };

      let poll;
      if (pollId) {
        poll = await services.Poll.update(pollId, {
          ...payload,
          total_reserved: existingReservations.length,
        });
      } else {
        poll = await services.Poll.create({
          ...payload,
          total_reserved: 0,
          admin_id: admin.id,
          group: adminGroup(admin),
        });
      }

      const keptIds = [];
      for (const dep of parsedDepartments.departments) {
        if (dep.id && existingDeps.some((x) => x.id === dep.id)) {
          await services.Department.update(dep.id, {
            name: dep.name,
            description: dep.description,
            icon: dep.icon,
            capacity: dep.capacity,
            order: dep.order,
          });
          keptIds.push(dep.id);
        } else {
          const created = await services.Department.create({
            poll_id: poll.id,
            name: dep.name,
            description: dep.description,
            icon: dep.icon,
            capacity: dep.capacity,
            order: dep.order,
          });
          keptIds.push(created.id);
        }
      }

      for (const dep of existingDeps) {
        if (!keptIds.includes(dep.id)) {
          if ((reservedByDept[dep.id] || 0) > 0) {
            return Response.json(
              { error: `لا يمكن حذف «${dep.name}» لوجود حجوزات عليه.` },
              { status: 400 }
            );
          }
          await services.Department.delete(dep.id);
        }
      }

      await audit(services, admin, pollId ? 'poll_update' : 'poll_create', poll.id, poll.title);
      const detail = await loadPollDetail(services, poll, { nowMs, adminView: true });
      return Response.json({ ok: true, poll: detail });
    }

    if (body.action === 'setStatus') {
      const pollId = String(body.poll_id || '');
      const status = String(body.status || '');
      if (!['draft', 'scheduled', 'closed'].includes(status)) {
        return Response.json({ error: 'حالة غير معروفة.' }, { status: 400 });
      }
      const poll = await services.Poll
        .get(pollId)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!poll) return Response.json({ error: 'التصويت غير موجود.' }, { status: 404 });
      const patch = { status };
      if (status === 'closed') patch.closed_at = new Date().toISOString();
      if (status === 'scheduled') patch.closed_at = '';
      const updated = await services.Poll.update(pollId, patch);
      await audit(services, admin, `poll_${status}`, pollId, poll.title);
      return Response.json({ ok: true, poll: updated });
    }

    if (body.action === 'duplicate') {
      const source = await services.Poll
        .get(String(body.poll_id || ''))
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!source) return Response.json({ error: 'التصويت غير موجود.' }, { status: 404 });
      const sourceDeps = asArray(
        await services.Department.filter({ poll_id: source.id }, { sort: 'order', limit: 100 })
      );
      const month = Number(body.month) || Number(source.month) || 1;
      const year = Number(body.year) || Number(source.year) || new Date().getFullYear();
      const created = await services.Poll.create({
        title: String(body.title || `${source.title} (نسخة)`).slice(0, 120),
        month,
        year,
        start_at: source.start_at,
        end_at: source.end_at,
        timezone: source.timezone || 'Africa/Cairo',
        status: 'draft',
        visibility: source.visibility === 'private' ? 'private' : 'public',
        results_public: Boolean(source.results_public),
        capacities_visible: Boolean(source.capacities_visible),
        instructions: source.instructions || '',
        total_capacity: sourceDeps.reduce((sum, d) => sum + (Number(d.capacity) || 0), 0),
        total_reserved: 0,
        admin_id: admin.id,
        group: adminGroup(admin),
      });
      let index = 0;
      for (const dep of sourceDeps) {
        await services.Department.create({
          poll_id: created.id,
          name: dep.name,
          description: dep.description || '',
          icon: dep.icon || '',
          capacity: Number(dep.capacity) || 1,
          order: index,
        });
        index += 1;
      }
      await audit(services, admin, 'poll_duplicate', created.id, created.title);
      return Response.json({ ok: true, poll_id: created.id });
    }

    if (body.action === 'adminSeat') {
      const pollId = String(body.poll_id || '');
      const poll = await services.Poll
        .get(pollId)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!poll) return Response.json({ error: 'التصويت غير موجود.' }, { status: 404 });
      if (poll.status === 'draft') {
        return Response.json(
          { error: 'انشر التصويت الأول، وبعدها تقدر تحجز مقعد المسؤول.' },
          { status: 400 }
        );
      }
      const endMs = Date.parse(poll.end_at);
      if (poll.status === 'closed' || (Number.isFinite(endMs) && nowMs >= endMs)) {
        return Response.json(
          { error: 'التصويت انتهى، مفيش تعديل على مقعد المسؤول.' },
          { status: 400 }
        );
      }

      const pollReservations = asArray(
        await services.Reservation.filter({ poll_id: pollId }, { limit: 200 })
      );
      const existingSeats = pollReservations.filter((r) => r.is_admin === true);
      const departments = asArray(
        await services.Department.filter({ poll_id: pollId }, { sort: 'order', limit: 100 })
      );

      if (body.seat_action === 'release') {
        for (const seat of existingSeats) {
          await services.Reservation.delete(seat.id);
        }
        const remaining = asArray(
          await services.Reservation.filter({ poll_id: pollId }, { limit: 200 })
        );
        await services.Poll.update(pollId, {
          total_reserved: remaining.length,
          completed_at: allDepartmentsFull(departments, remaining)
            ? poll.completed_at || new Date().toISOString()
            : '',
        });
        await audit(services, admin, 'admin_seat_release', pollId, poll.title);
        const detail = await loadPollDetail(services, poll, { nowMs, adminView: true });
        return Response.json({ ok: true, poll: detail });
      }

      const department = departments.find((d) => d.id === String(body.department_id || ''));
      if (!department) return Response.json({ error: 'القسم غير موجود.' }, { status: 400 });

      const capacity = Number(department.capacity) || 0;
      if (capacity < 2) {
        return Response.json(
          { error: 'سعة القسم لازم تكون مقعدين على الأقل عشان ياخد المسؤول مقعد.' },
          { status: 400 }
        );
      }
      const participantsInDept = pollReservations.filter(
        (r) => r.department_id === department.id && r.is_admin !== true
      ).length;
      if (participantsInDept > capacity - 1) {
        return Response.json(
          { error: 'القسم اتملى، اختار قسم تاني لمقعد المسؤول.' },
          { status: 400 }
        );
      }

      for (const seat of existingSeats) {
        if (seat.department_id !== department.id) await services.Reservation.delete(seat.id);
      }
      const sameSeat = existingSeats.find((seat) => seat.department_id === department.id);
      if (!sameSeat) {
        const reservedAt = new Date();
        await services.Reservation.create({
          poll_id: pollId,
          department_id: department.id,
          participant_id: `admin:${admin.id}`,
          is_admin: true,
          admin_label: 'المسؤول',
          reserved_at: reservedAt.toISOString(),
          reserved_at_ms: reservedAt.getTime(),
          sequence: pollReservations.length + 1,
        });
      }

      const finalReservations = asArray(
        await services.Reservation.filter({ poll_id: pollId }, { limit: 200 })
      );
      const finished = allDepartmentsFull(departments, finalReservations);
      const updated = await services.Poll.update(pollId, {
        total_reserved: finalReservations.length,
        completed_at: finished ? new Date().toISOString() : '',
      });
      await audit(
        services,
        admin,
        'admin_seat_reserve',
        pollId,
        `${poll.title} · ${department.name}`
      );
      const detail = await loadPollDetail(services, updated, { nowMs, adminView: true });
      return Response.json({ ok: true, poll: detail });
    }

    if (body.action === 'delete') {
      const pollId = String(body.poll_id || '');
      const poll = await services.Poll
        .get(pollId)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!poll) return Response.json({ error: 'التصويت غير موجود.' }, { status: 404 });
      const reservations = asArray(
        await services.Reservation.filter({ poll_id: pollId }, { limit: 500 })
      );
      for (const row of reservations) await services.Reservation.delete(row.id);
      const departments = asArray(
        await services.Department.filter({ poll_id: pollId }, { limit: 100 })
      );
      for (const department of departments) await services.Department.delete(department.id);
      await services.Poll.delete(pollId);
      await audit(services, admin, 'poll_delete', pollId, poll.title);
      return Response.json({ ok: true });
    }

    return Response.json({ error: 'طلب غير معروف.' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}