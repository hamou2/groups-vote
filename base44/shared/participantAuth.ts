import { dropMemo, memoize } from './cache.ts';
import { randomToken, sha256Hex } from './crypto.ts';

const SESSION_TTL_MS = 365 * 24 * 60 * 60 * 1000;
// A signed-in participant is re-read at most once a minute, so a crowd opening
// the app together does not multiply session lookups.
const SESSION_CACHE_MS = 60 * 1000;

function asArray(result) {
  if (!result) return [];
  return Array.isArray(result) ? result : result.items || [];
}

export function cleanName(raw) {
  const name = String(raw || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!name) return { error: 'الاسم بالكامل مطلوب.' };
  if (name.length < 2) return { error: 'الاسم قصير جدًا، اكتب الاسم بالكامل.' };
  if (name.length > 80) return { error: 'الاسم طويل جدًا.' };
  return { name };
}

export function cleanGender(raw) {
  const gender = String(raw || '');
  if (gender !== 'male' && gender !== 'female') return { error: 'اختر النوع أولاً.' };
  return { gender };
}

export const GROUPS = ['1A', '1B', '1C', '2A', '2B', '2C', '3A', '3B', '3C', '4A', '4B', '4C'];

export function cleanGroup(raw) {
  const group = String(raw || '').trim().toUpperCase();
  if (!GROUPS.includes(group)) return { error: 'اختر مجموعتك أولاً.' };
  return { group };
}

function normalizeName(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

// Names are how a participant signs back in, so two accounts may not share one.
export async function nameTaken(services, name, exceptId) {
  const wanted = normalizeName(name);
  if (!wanted) return false;
  const people = asArray(await services.Participant.filter({}, { limit: 500 }));
  // Accounts sitting in the admin's trash free their name again.
  return people.some(
    (p) => p.id !== exceptId && !p.deleted_at && normalizeName(p.full_name) === wanted
  );
}

export function cleanPhoto(raw) {
  if (raw === undefined || raw === null || raw === '') return { photo_url: '' };
  const value = String(raw).trim();
  if (!/^https?:\/\/[^\s]+$/i.test(value) || value.length > 600) return { error: 'رابط الصورة غير صالح.' };
  return { photo_url: value };
}

export async function issueSession(services, participantId, recoveryCodeHash) {
  const token = randomToken(32);
  const tokenHash = await sha256Hex(token);
  const payload = {
    participant_id: participantId,
    token_hash: tokenHash,
    expires_at_ms: Date.now() + SESSION_TTL_MS,
  };
  if (recoveryCodeHash) payload.recovery_code_hash = recoveryCodeHash;
  await services.ParticipantSession.create(payload);
  return token;
}

function sessionKey(tokenHash) {
  return `session:${tokenHash}`;
}

export async function requireParticipant(services, token) {
  if (!token || typeof token !== 'string' || token.length < 20) return null;
  const tokenHash = await sha256Hex(token);
  return memoize(sessionKey(tokenHash), SESSION_CACHE_MS, async () => {
    const page = await services.ParticipantSession.filter({ token_hash: tokenHash }, { limit: 1 });
    const session = asArray(page)[0];
    if (!session) return null;
    if (!(Number(session.expires_at_ms) > Date.now())) return null;
    const participant = await services.Participant
      .get(session.participant_id)
      .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    if (!participant || participant.deleted_at) return null;
    return { ...participant, session_id: session.id };
  });
}

export async function forgetSession(token) {
  if (!token || typeof token !== 'string') return;
  dropMemo(sessionKey(await sha256Hex(token)));
}

export function publicProfile(participant) {
  if (!participant) return null;
  return {
    id: participant.id,
    full_name: participant.full_name,
    group: participant.group || '',
    gender: participant.gender,
    photo_url: participant.photo_url || '',
    created_date: participant.created_date || '',
  };
}

// The owner's own view only: never used in poll details, which other
// participants can read.
export function ownProfile(participant) {
  if (!participant) return null;
  return {
    ...publicProfile(participant),
    personal_code: participant.personal_code || '',
    recovery_code: participant.recovery_code || '',
  };
}