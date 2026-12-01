import { hashPassword, randomToken, sha256Hex } from './crypto.ts';

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

export const ADMIN_GROUPS = [
  '1A', '1B', '1C',
  '2A', '2B', '2C',
  '3A', '3B', '3C',
  '4A', '4B', '4C',
];

// The account created from the server secrets belongs to 3B.
export const DEFAULT_ADMIN_GROUP = '3B';

export function adminGroup(admin) {
  return String(admin?.group || DEFAULT_ADMIN_GROUP);
}
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_WINDOW_MS = 15 * 60 * 1000;

function asArray(result) {
  if (!result) return [];
  return Array.isArray(result) ? result : result.items || [];
}

export async function ensureSeeded(services, username, password) {
  const existing = await services.AdminUser.filter({}, { limit: 1 });
  if (asArray(existing).length > 0) return { seeded: true, created: false };
  if (!username || !password) return { seeded: false, created: false };
  const { salt, hash } = await hashPassword(password);
  await services.AdminUser.create({
    username: String(username).trim(),
    group: DEFAULT_ADMIN_GROUP,
    password_hash: hash,
    salt,
    failed_attempts: 0,
    locked_until_ms: 0,
  });
  return { seeded: true, created: true };
}

export async function createSession(services, adminId) {
  const token = randomToken(32);
  const tokenHash = await sha256Hex(token);
  await services.AdminSession.create({
    admin_id: adminId,
    token_hash: tokenHash,
    expires_at_ms: Date.now() + SESSION_TTL_MS,
  });
  return token;
}

export async function requireAdmin(services, token) {
  if (!token || typeof token !== 'string' || token.length < 20) return null;
  const tokenHash = await sha256Hex(token);
  const page = await services.AdminSession.filter({ token_hash: tokenHash }, { limit: 1 });
  const session = asArray(page)[0];
  if (!session) return null;
  if (!(Number(session.expires_at_ms) > Date.now())) {
    await services.AdminSession.delete(session.id);
    return null;
  }
  const admin = await services.AdminUser
    .get(session.admin_id)
    .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
  if (!admin) return null;
  return { ...admin, session_id: session.id };
}

export async function isValidAdminToken(services, token) {
  const admin = await requireAdmin(services, token);
  return Boolean(admin);
}

export async function audit(services, admin, action, recordRef, details) {
  await services.AdminAuditLog.create({
    admin_id: admin?.id || '',
    admin_username: admin?.username || '',
    action,
    record_ref: recordRef || '',
    details: details || '',
    at_iso: new Date().toISOString(),
  });
}