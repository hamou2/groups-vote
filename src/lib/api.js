import { base44 } from '@/api/base44Client';

const ADMIN_TOKEN_KEY = 'g3b_admin_token';
export const PARTICIPANT_TOKEN_KEY = 'g3b_participant_token';

export function getAdminToken() {
  try {
    return localStorage.getItem(ADMIN_TOKEN_KEY) || '';
  } catch (error) {
    return '';
  }
}

export function setAdminToken(token) {
  try {
    if (token) localStorage.setItem(ADMIN_TOKEN_KEY, token);
    else localStorage.removeItem(ADMIN_TOKEN_KEY);
  } catch (error) {
    /* storage unavailable */
  }
}

function readParticipantToken() {
  try {
    return localStorage.getItem(PARTICIPANT_TOKEN_KEY) || '';
  } catch (error) {
    return '';
  }
}

// When many people use the app at the same moment the server may ask us to wait
// a few seconds instead of failing. Waiting and retrying keeps it invisible.
function retryDelay(error) {
  const status = error && error.response && error.response.status;
  if (status !== 429) return 0;
  const data = error.response.data;
  const text = data && typeof data.error === 'string' ? data.error : '';
  if (!/rate limit/i.test(text)) return 0;
  const match = text.match(/retry after (\d+)/i);
  return match ? (Number(match[1]) + 1) * 1000 : 4000;
}

async function invoke(name, payload, attempt = 0) {
  try {
    const response = await base44.functions.invoke(name, payload || {});
    return response.data || {};
  } catch (error) {
    const delay = retryDelay(error);
    if (delay && attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, delay));
      return invoke(name, payload, attempt + 1);
    }
    const data = error && error.response && error.response.data;
    const status = error && error.response && error.response.status;
    if (status === 402) {
      return {
        error:
          'الخدمة متوقفة مؤقتًا: تم استهلاك حد الاستخدام الشهري للمنصة، والسيرفر مش بيقبل طلبات حاليًا. لازم ترقية الخطة أو الانتظار لحد التجديد.',
        http_status: 402,
        quota: true,
      };
    }
    if (data && typeof data === 'object') {
      return { ...data, http_status: status };
    }
    throw error;
  }
}

export const api = {
  pollState: (params) =>
    invoke('getPollState', { ...(params || {}), participant_token: readParticipantToken() }),
  participant: (action, payload) => invoke('participantAuth', { ...(payload || {}), action }),
  reserve: (payload) => invoke('participantReserve', payload || {}),
  adminAuth: (action, payload) =>
    invoke('adminAuth', { ...(payload || {}), action, token: getAdminToken() }),
  adminPolls: (action, payload) =>
    invoke('adminPolls', { ...(payload || {}), action, token: getAdminToken() }),
  adminData: (action, payload) =>
    invoke('adminData', { ...(payload || {}), action, token: getAdminToken() }),
  roster: (action, payload) =>
    invoke('rosterAdmin', { ...(payload || {}), action, token: getAdminToken() }),
  rosterGenerate: (payload) =>
    invoke('rosterGenerate', { ...(payload || {}), token: getAdminToken() }),
};