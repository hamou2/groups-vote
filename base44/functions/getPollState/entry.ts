import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { cachedEntities } from '../../shared/cache.ts';
import { isValidAdminToken } from '../../shared/adminAuth.ts';
import { requireParticipant } from '../../shared/participantAuth.ts';
import { lightStatus, loadPollDetail, pickCurrentPoll } from '../../shared/pollState.ts';

function asArray(result) {
  if (!result) return [];
  return Array.isArray(result) ? result : result.items || [];
}

// The departments and the admin accounts rarely change, while reservations and
// names move constantly: short windows keep a crowd from each paying for every
// read without letting the visible capacity drift far behind.
const CONFIG_CACHE_MS = 30000;
const POLL_CACHE_MS = 5000;
const LIVE_CACHE_MS = 6000;
// A poll carries its own open/close times, so around those two moments it is read
// fresh: the panel opens and closes exactly on time instead of waiting for a cache
// window to expire.
const BOUNDARY_FRESH_MS = 60000;

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const services = base44.asServiceRole.entities;
    const reads = {
      ...cachedEntities(services, CONFIG_CACHE_MS, ['Department', 'AdminUser']),
      ...cachedEntities(services, POLL_CACHE_MS, ['Poll']),
      ...cachedEntities(services, LIVE_CACHE_MS, ['Reservation', 'Participant']),
    };
    const nowMs = Date.now();

    const pollQuery = { status: { $ne: 'draft' } };
    const pollOptions = { sort: '-start_at', limit: 50 };
    let polls = asArray(await reads.Poll.filter(pollQuery, pollOptions));
    const nearBoundary = polls.some((p) =>
      [p.start_at, p.end_at].some((iso) => {
        const at = Date.parse(iso);
        return Number.isFinite(at) && Math.abs(at - nowMs) <= BOUNDARY_FRESH_MS;
      })
    );
    if (nearBoundary) polls = asArray(await services.Poll.filter(pollQuery, pollOptions));

    // A poll belongs to the group of the admin who created it; older polls only
    // carry the admin id, so their group is resolved from the admin account.
    const admins = asArray(await reads.AdminUser.list({ limit: 100 }));
    const groupByAdmin = {};
    admins.forEach((a) => {
      groupByAdmin[a.id] = a.group || '';
    });
    const pollGroup = (p) => p.group || groupByAdmin[p.admin_id] || '';

    const viewer = body && body.participant_token
      ? await requireParticipant(services, body.participant_token)
      : null;
    const participantId = viewer ? viewer.id : '';

    // The home page belongs to one group: only that group's polls drive the
    // voting panel and its results. A poll whose viewing is public still shows
    // up for everyone in the live and upcoming lists.
    const viewerGroup = viewer ? String(viewer.group || '') : '';
    const groupPolls = viewerGroup ? polls.filter((p) => pollGroup(p) === viewerGroup) : [];
    // A visitor who has not signed up yet still sees the public poll that is running
    // or coming up, so the home page never blanks out and the sign-up form always has
    // a poll to sign up for. Once a participant has a group, only that group counts.
    const homePolls = viewerGroup
      ? groupPolls
      : polls.filter((p) => p.visibility !== 'private');
    const visiblePolls = polls.filter(
      (p) => p.visibility !== 'private' || (viewerGroup && pollGroup(p) === viewerGroup)
    );

    // A group whose admin closed registration shows as complete in the sign-up form.
    const groupSettings = asArray(await services.GroupSetting.list({ limit: 50 }));
    const closedGroups = groupSettings
      .filter((s) => s.registration_open === false)
      .map((s) => s.group)
      .filter(Boolean);

    const chosen = pickCurrentPoll(homePolls, nowMs);
    const current = chosen ? await loadPollDetail(reads, chosen, { nowMs, participantId }) : null;

    // Nothing is running right now, so the home page shows the most recent poll
    // that finished, with its departments and the people who took each one.
    const latestFinished = !chosen
      ? homePolls.find((p) => Boolean(p.completed_at) || lightStatus(p, nowMs) === 'closed') || null
      : null;
    const latest = latestFinished
      ? await loadPollDetail(reads, latestFinished, { nowMs, participantId })
      : null;

    // The open poll is already counted in `current`. Other polls that are still
    // running get exact counts (hidden admin seats); finished polls use the
    // totals stored on the poll itself, so no extra reads are needed for them.
    const needCounts = visiblePolls.filter((p) => {
      const status = lightStatus(p, nowMs);
      const revealed = status === 'closed' || Boolean(p.completed_at);
      return !revealed && (!current || current.id !== p.id);
    });
    const counted = await Promise.all(
      needCounts.map(async (p) => ({
        id: p.id,
        // A seat held for the admin is not public yet, so it is left out here.
        total: await reads.Reservation.count({ poll_id: p.id, is_admin: { $ne: true } }),
      }))
    );
    const counts = {};
    counted.forEach((row) => {
      counts[row.id] = row;
    });

    const summaries = visiblePolls
      .map((p) => {
        const status = lightStatus(p, nowMs);
        const revealed = status === 'closed' || Boolean(p.completed_at);
        const watchable = status === 'active' || status === 'scheduled';
        // Watching a running public poll is open to everyone; a finished poll's
        // results stay with its own group.
        const canView =
          Boolean(viewerGroup && pollGroup(p) === viewerGroup) ||
          (p.visibility !== 'private' && watchable && !p.completed_at);
        const base = {
          id: p.id,
          title: p.title,
          group: pollGroup(p),
          can_view: canView,
          month: Number(p.month) || 0,
          year: Number(p.year) || 0,
          start_at: p.start_at,
          end_at: p.end_at,
          timezone: p.timezone || 'Africa/Cairo',
          status,
          results_public: Boolean(p.results_public),
          closed_at: p.closed_at || '',
        };

        if (current && current.id === p.id) {
          return {
            ...base,
            total_capacity: current.total_capacity,
            total_reserved: current.total_reserved,
          };
        }

        // Capacity stays as configured for everyone; a hidden admin seat only
        // shows up as one taken place, never as a smaller capacity.
        const data = counts[p.id];
        return {
          ...base,
          total_capacity: Number(p.total_capacity) || 0,
          total_reserved: data ? data.total : Number(p.total_reserved) || 0,
        };
      })
      .sort((a, b) => Date.parse(b.end_at) - Date.parse(a.end_at));

    let selected = null;
    if (body && typeof body.poll_id === 'string' && body.poll_id) {
      const target = polls.find((p) => p.id === body.poll_id);
      if (target) {
        const adminView = body.admin_token
          ? await isValidAdminToken(services, body.admin_token)
          : false;
        const targetStatus = lightStatus(target, nowMs);
        const allowed =
          adminView ||
          (viewerGroup && pollGroup(target) === viewerGroup) ||
          (target.visibility !== 'private' &&
            !target.completed_at &&
            (targetStatus === 'active' || targetStatus === 'scheduled'));
        if (allowed && (target.results_public || adminView)) {
          selected = await loadPollDetail(reads, target, { nowMs, adminView, participantId });
        }
      }
    }

    return Response.json({
      server_time: new Date(nowMs).toISOString(),
      current,
      latest,
      polls: summaries,
      selected,
      closed_groups: closedGroups,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}