function asArray(result) {
  if (!result) return [];
  return Array.isArray(result) ? result : result.items || [];
}

export function reservationOrder(a, b) {
  const ta = Number(a.reserved_at_ms) || 0;
  const tb = Number(b.reserved_at_ms) || 0;
  if (ta !== tb) return ta - tb;
  const sa = Number(a.sequence) || 0;
  const sb = Number(b.sequence) || 0;
  if (sa !== sb) return sa - sb;
  const da = String(a.created_date || '');
  const db = String(b.created_date || '');
  if (da !== db) return da < db ? -1 : 1;
  return String(a.id) < String(b.id) ? -1 : 1;
}

export function sortReservations(list) {
  return [...list].sort(reservationOrder);
}

export function departmentCounts(departments, reservations) {
  const counts = {};
  departments.forEach((d) => {
    counts[d.id] = 0;
  });
  reservations.forEach((r) => {
    if (counts[r.department_id] !== undefined) counts[r.department_id] += 1;
    else counts[r.department_id] = 1;
  });
  return counts;
}

export function adminSeatCounts(reservations) {
  const counts = {};
  reservations.forEach((r) => {
    if (r.is_admin !== true) return;
    counts[r.department_id] = (counts[r.department_id] || 0) + 1;
  });
  return counts;
}

export function participantCapacity(department, adminSeats) {
  return Math.max(0, (Number(department.capacity) || 0) - (Number(adminSeats) || 0));
}

export function allDepartmentsFull(departments, reservations) {
  if (!departments.length) return false;
  const participants = reservations.filter((r) => r.is_admin !== true);
  const counts = departmentCounts(departments, participants);
  const seats = adminSeatCounts(reservations);
  return departments.every(
    (d) => (counts[d.id] || 0) >= participantCapacity(d, seats[d.id] || 0)
  );
}

export function computePollStatus(poll, departments, reservations, nowMs) {
  if (!poll) return 'closed';
  if (poll.status === 'draft') return 'draft';
  if (poll.status === 'closed') return 'closed';
  if (allDepartmentsFull(departments, reservations)) return 'completed';
  const end = Date.parse(poll.end_at);
  if (Number.isFinite(end) && nowMs >= end) return 'closed';
  const start = Date.parse(poll.start_at);
  if (Number.isFinite(start) && nowMs < start) return 'scheduled';
  return 'active';
}

export function lightStatus(poll, nowMs) {
  if (!poll) return 'closed';
  if (poll.status === 'draft') return 'draft';
  if (poll.status === 'closed') return 'closed';
  const end = Date.parse(poll.end_at);
  if (Number.isFinite(end) && nowMs >= end) return 'closed';
  const start = Date.parse(poll.start_at);
  if (Number.isFinite(start) && nowMs < start) return 'scheduled';
  return 'active';
}

export async function loadPollDetail(services, poll, options) {
  const opts = options || {};
  const nowMs = Number(opts.nowMs) || Date.now();
  const adminView = Boolean(opts.adminView);

  const [departments, reservations] = await Promise.all([
    services.Department.filter({ poll_id: poll.id }, { sort: 'order', limit: 100 }).then(asArray),
    services.Reservation.filter({ poll_id: poll.id }, { limit: 200 }).then(asArray),
  ]);

  const participantIds = Array.from(
    new Set(
      reservations
        .filter((r) => r.is_admin !== true)
        .map((r) => r.participant_id)
        .filter(Boolean)
    )
  );
  let participants = [];
  if (participantIds.length) {
    participants = await services.Participant
      .filter({ id: { $in: participantIds } }, { limit: 200 })
      .then(asArray);
  }
  const participantMap = {};
  participants.forEach((p) => {
    participantMap[p.id] = p;
  });

  const status = computePollStatus(poll, departments, reservations, nowMs);
  const revealAdminSeats = adminView || status === 'closed' || status === 'completed';
  const hideDetails = !adminView && !poll.capacities_visible && (status === 'scheduled' || status === 'draft');

  let totalCapacity = 0;
  let totalReserved = 0;

  const departmentList = departments.map((d, index) => {
    const allRows = sortReservations(reservations.filter((r) => r.department_id === d.id));
    const adminRows = allRows.filter((r) => r.is_admin === true);
    // Participants keep their queue order; a revealed admin seat closes the list.
    const rows = revealAdminSeats
      ? [...allRows.filter((r) => r.is_admin !== true), ...adminRows]
      : allRows.filter((r) => r.is_admin !== true);
    const capacity = Number(d.capacity) || 0;
    // The advertised capacity always stays exactly as configured, and a seat held
    // for the admin stays invisible until the poll ends: before that the counters
    // reflect participants only, even though the backend keeps the seat blocked.
    const reserved = revealAdminSeats ? allRows.length : rows.length;
    const remaining = Math.max(0, capacity - reserved);
    totalCapacity += capacity;
    totalReserved += reserved;
    return {
      id: d.id,
      name: d.name,
      description: d.description || '',
      icon: d.icon || '',
      order: Number(d.order) || index,
      capacity: hideDetails ? null : capacity,
      reserved_count: hideDetails ? null : reserved,
      remaining: hideDetails ? null : remaining,
      is_full: hideDetails ? false : remaining === 0,
      admin_seats: revealAdminSeats ? adminRows.length : 0,
      reservations: hideDetails
        ? []
        : rows.map((r, i) => {
            const isAdmin = r.is_admin === true;
            const p = isAdmin ? {} : participantMap[r.participant_id] || {};
            return {
              id: r.id,
              rank: i + 1,
              sequence: Number(r.sequence) || i + 1,
              reserved_at: r.reserved_at,
              changed_at: isAdmin ? '' : r.changed_at || '',
              name: isAdmin ? r.admin_label || 'المسؤول' : p.full_name || 'مشارك',
              group: isAdmin ? '' : p.group || '',
              gender: isAdmin ? 'male' : p.gender || 'male',
              photo_url: isAdmin ? '' : p.photo_url || '',
              is_admin: isAdmin,
              is_mine: Boolean(opts.participantId) && r.participant_id === opts.participantId,
            };
          }),
    };
  });

  return {
    id: poll.id,
    title: poll.title,
    month: Number(poll.month) || 0,
    year: Number(poll.year) || 0,
    start_at: poll.start_at,
    end_at: poll.end_at,
    timezone: poll.timezone || 'Africa/Cairo',
    instructions: poll.instructions || '',
    results_public: Boolean(poll.results_public),
    capacities_visible: Boolean(poll.capacities_visible),
    stored_status: poll.status,
    closed_at: poll.closed_at || '',
    status,
    details_hidden: hideDetails,
    total_capacity: totalCapacity,
    total_reserved: totalReserved,
    remaining: Math.max(0, totalCapacity - totalReserved),
    departments: departmentList,
  };
}

export function pickCurrentPoll(polls, nowMs) {
  const open = polls.filter((p) => lightStatus(p, nowMs) === 'active');
  if (open.length) {
    return open.sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at))[0];
  }
  const upcoming = polls.filter((p) => lightStatus(p, nowMs) === 'scheduled');
  if (upcoming.length) {
    return upcoming.sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at))[0];
  }
  // A finished poll is no longer "current": it disappears from the home page and
  // the voting page, and only its results stay reachable.
  return null;
}