import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { secrets } from 'base44:runtime';
import {
  ADMIN_GROUPS,
  adminGroup,
  audit,
  createSession,
  ensureSeeded,
  requireAdmin,
} from '../../shared/adminAuth.ts';
import { hashPassword, verifyPassword } from '../../shared/crypto.ts';

function asArray(result) {
  if (!result) return [];
  return Array.isArray(result) ? result : result.items || [];
}

function readSecret(name) {
  try {
    return secrets.get(name) || '';
  } catch (error) {
    return '';
  }
}

const INVALID = 'اسم المستخدم أو كلمة المرور غير صحيحة.';
const OWNER_GROUP = '3B';
const MIN_PASSWORD_LENGTH = 6;

function headerValue(req, name) {
  try {
    const headers = req && req.headers;
    if (!headers || typeof headers.get !== 'function') return '';
    return String(headers.get(name) || '').trim();
  } catch (error) {
    return '';
  }
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value || '');
  } catch (error) {
    return value || '';
  }
}

// من فين جاي الطلب: عنوان الـIP والجهاز والبلد لو السيرفر بيبعتهم.
function clientInfo(req) {
  const forwarded = headerValue(req, 'x-forwarded-for').split(',')[0].trim();
  const ip = forwarded || headerValue(req, 'x-real-ip') || headerValue(req, 'cf-connecting-ip');
  const userAgent = headerValue(req, 'user-agent').slice(0, 300);
  const country = headerValue(req, 'cf-ipcountry') || headerValue(req, 'x-vercel-ip-country');
  const city = safeDecode(headerValue(req, 'x-vercel-ip-city'));
  let device = 'كمبيوتر';
  if (/ipad|tablet/i.test(userAgent)) device = 'تابلت';
  else if (/iphone|android.*mobile|mobile/i.test(userAgent)) device = 'موبايل';
  return {
    ip: ip || '',
    device,
    user_agent: userAgent,
    location: [city, country].filter(Boolean).join('، '),
  };
}

async function logLogin(services, who, info, success, note) {
  await services.AdminLoginLog.create({
    admin_id: (who && who.id) || '',
    admin_username: (who && who.username) || '',
    group: who && who.group ? adminGroup(who) : '',
    at_iso: new Date().toISOString(),
    ip: info.ip,
    device: info.device,
    location: info.location,
    user_agent: info.user_agent,
    success: Boolean(success),
    note: note || '',
  });
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const action = body.action;
    const services = base44.asServiceRole.entities;
    const configuredUsername = readSecret('ADMIN_USERNAME');
    const configuredPassword = readSecret('ADMIN_INITIAL_PASSWORD');

    if (action === 'status') {
      const admins = asArray(await services.AdminUser.filter({}, { limit: 1 }));
      return Response.json({
        seeded: admins.length > 0,
        secrets_configured: Boolean(configuredUsername && configuredPassword),
      });
    }

    if (action === 'login') {
      const seeded = await ensureSeeded(services, configuredUsername, configuredPassword);
      if (!seeded.seeded) {
        return Response.json({ error: 'لم يتم إعداد بيانات المسؤول على السيرفر بعد.' }, { status: 503 });
      }

      const inputUser = String(body.username || '').trim();
      const inputPass = String(body.password || '');
      const inputGroup = String(body.group || '').trim();
      const info = clientInfo(req);
      if (!inputUser || !inputPass) {
        return Response.json({ error: INVALID }, { status: 401 });
      }
      if (!ADMIN_GROUPS.includes(inputGroup)) {
        return Response.json({ error: 'اختار المجموعة اللي أنت مسؤول عنها.' }, { status: 400 });
      }

      const admin = asArray(await services.AdminUser.filter({ username: inputUser }, { limit: 1 }))[0];
      if (!admin) {
        await logLogin(
          services,
          { id: '', username: inputUser, group: inputGroup },
          info,
          false,
          'اسم مستخدم غير معروف'
        );
        return Response.json({ error: INVALID }, { status: 401 });
      }

      const lockedUntil = Number(admin.locked_until_ms) || 0;
      if (lockedUntil > Date.now()) {
        const minutes = Math.ceil((lockedUntil - Date.now()) / 60000);
        await logLogin(services, admin, info, false, 'الحساب مقفول مؤقتًا');
        return Response.json(
          { error: `تم قفل الدخول مؤقتًا بعد محاولات كثيرة. جرّب بعد ${minutes} دقيقة.` },
          { status: 429 }
        );
      }

      const valid = await verifyPassword(inputPass, admin.salt, admin.password_hash);
      if (!valid) {
        const failed = (Number(admin.failed_attempts) || 0) + 1;
        const lock = failed >= 5 ? Date.now() + 15 * 60 * 1000 : 0;
        await services.AdminUser.update(admin.id, {
          failed_attempts: lock ? 0 : failed,
          locked_until_ms: lock,
        });
        await logLogin(services, admin, info, false, 'كلمة مرور غير صحيحة');
        await audit(services, admin, 'login_failed', admin.id, 'محاولة دخول فاشلة');
        return Response.json({ error: INVALID }, { status: 401 });
      }

      const group = adminGroup(admin);
      if (inputGroup && group !== inputGroup) {
        await logLogin(services, admin, info, false, `محاولة دخول لمجموعة ${inputGroup}`);
        await audit(services, admin, 'login_failed', admin.id, `محاولة دخول لمجموعة ${inputGroup}`);
        return Response.json(
          { error: 'الحساب ده مش مسؤول المجموعة دي. اتأكد من اختيار مجموعتك الصح.' },
          { status: 401 }
        );
      }

      await services.AdminUser.update(admin.id, {
        failed_attempts: 0,
        locked_until_ms: 0,
        group,
      });
      const token = await createSession(services, admin.id);
      await logLogin(services, admin, info, true, `تسجيل دخول ناجح — ${group}`);
      await audit(services, admin, 'login', admin.id, `تسجيل دخول ناجح — ${group}`);
      return Response.json({ token, username: admin.username, group });
    }

    if (action === 'me') {
      const admin = await requireAdmin(services, body.token);
      if (!admin) return Response.json({ admin: null });
      return Response.json({ admin: { username: admin.username, group: adminGroup(admin) } });
    }

    if (action === 'logout') {
      const admin = await requireAdmin(services, body.token);
      if (admin) {
        await services.AdminSession.delete(admin.session_id);
        await audit(services, admin, 'logout', admin.id, 'تسجيل خروج');
      }
      return Response.json({ ok: true });
    }

    if (action === 'passwordStatus') {
      const admin = await requireAdmin(services, body.token);
      if (!admin) {
        return Response.json({ error: 'انتهت الجلسة، سجّل دخول من جديد.' }, { status: 401 });
      }
      const history = asArray(
        await services.AdminPasswordRequest.filter(
          { admin_id: admin.id },
          { sort: '-requested_at', limit: 5 }
        )
      );
      return Response.json({
        is_owner: adminGroup(admin) === OWNER_GROUP,
        username: admin.username || '',
        requests: history.map((item) => ({
          id: item.id,
          status: item.status,
          new_username: item.new_username || '',
          password_change: item.password_change === true,
          requested_at: item.requested_at || '',
          decided_at: item.decided_at || '',
          decided_by: item.decided_by || '',
        })),
      });
    }

    // تغيير كلمة السر مش فوري: الطلب بيتحفظ لحد ما مسؤول 3B يوافق عليه.
    if (action === 'passwordRequest') {
      const admin = await requireAdmin(services, body.token);
      if (!admin) {
        return Response.json({ error: 'انتهت الجلسة، سجّل دخول من جديد.' }, { status: 401 });
      }
      if (adminGroup(admin) === OWNER_GROUP) {
        return Response.json(
          { error: 'حساب مسؤول 3B مش بيغيّر كلمة السر من هنا.' },
          { status: 400 }
        );
      }
      const current = String(body.current_password || '');
      const next = String(body.new_password || '');
      const wantedUsername = String(body.new_username || '').trim();
      const valid = await verifyPassword(current, admin.salt, admin.password_hash);
      if (!valid) {
        return Response.json({ error: 'كلمة المرور الحالية غير صحيحة.' }, { status: 400 });
      }
      const usernameChanged = Boolean(wantedUsername) && wantedUsername !== admin.username;
      const passwordChanged = Boolean(next);
      if (!usernameChanged && !passwordChanged) {
        return Response.json(
          { error: 'غيّر اسم المستخدم أو كلمة السر الأول.' },
          { status: 400 }
        );
      }
      if (usernameChanged) {
        if (wantedUsername.length < 3 || wantedUsername.length > 24) {
          return Response.json(
            { error: 'اسم المستخدم لازم يكون من 3 لـ 24 حرف.' },
            { status: 400 }
          );
        }
        if (!/^[A-Za-z0-9._-]+$/.test(wantedUsername)) {
          return Response.json(
            { error: 'اسم المستخدم بالإنجليزي والأرقام بس، ومن غير مسافات.' },
            { status: 400 }
          );
        }
        const taken = asArray(
          await services.AdminUser.filter({ username: wantedUsername }, { limit: 1 })
        )[0];
        if (taken && taken.id !== admin.id) {
          return Response.json({ error: 'اسم المستخدم ده مستخدم بالفعل.' }, { status: 400 });
        }
      }
      if (passwordChanged) {
        if (next.length < MIN_PASSWORD_LENGTH) {
          return Response.json(
            { error: `كلمة المرور الجديدة لازم تكون ${MIN_PASSWORD_LENGTH} حروف أو أرقام على الأقل.` },
            { status: 400 }
          );
        }
        if (next === current) {
          return Response.json(
            { error: 'كلمة المرور الجديدة لازم تختلف عن الحالية.' },
            { status: 400 }
          );
        }
      }
      const pending = asArray(
        await services.AdminPasswordRequest.filter(
          { admin_id: admin.id, status: 'pending' },
          { limit: 1 }
        )
      )[0];
      if (pending) {
        return Response.json(
          { error: 'عندك طلب مستني موافقة مسؤول 3B بالفعل.' },
          { status: 409 }
        );
      }
      const { salt, hash } = passwordChanged
        ? await hashPassword(next)
        : { salt: '', hash: '' };
      const requestedAt = new Date().toISOString();
      await services.AdminPasswordRequest.create({
        admin_id: admin.id,
        admin_username: admin.username,
        group: adminGroup(admin),
        status: 'pending',
        new_username: usernameChanged ? wantedUsername : '',
        password_change: passwordChanged,
        password_hash: hash,
        salt,
        requested_at: requestedAt,
        decided_at: '',
        decided_by: '',
      });
      const changeLabel = [
        usernameChanged ? `اسم المستخدم (${wantedUsername})` : '',
        passwordChanged ? 'كلمة السر' : '',
      ]
        .filter(Boolean)
        .join(' و');
      await audit(
        services,
        admin,
        'password_change_requested',
        admin.id,
        `طلب تغيير ${changeLabel} — ${adminGroup(admin)}`
      );
      return Response.json({ requested: true, requested_at: requestedAt });
    }

    if (action === 'passwordRequests') {
      const admin = await requireAdmin(services, body.token);
      if (!admin) {
        return Response.json({ error: 'انتهت الجلسة، سجّل دخول من جديد.' }, { status: 401 });
      }
      if (adminGroup(admin) !== OWNER_GROUP) {
        return Response.json({ error: 'الموافقة على كلمة السر لمسؤول 3B فقط.' }, { status: 403 });
      }
      const rows = asArray(
        await services.AdminPasswordRequest.filter({}, { sort: '-requested_at', limit: 100 })
      );
      return Response.json({
        pending: rows
          .filter((item) => item.status === 'pending')
          .map((item) => ({
            id: item.id,
            username: item.admin_username || '',
            group: item.group || '',
            new_username: item.new_username || '',
            password_change: item.password_change === true,
            requested_at: item.requested_at || '',
          })),
        decided: rows
          .filter((item) => item.status !== 'pending')
          .slice(0, 20)
          .map((item) => ({
            id: item.id,
            username: item.admin_username || '',
            group: item.group || '',
            new_username: item.new_username || '',
            password_change: item.password_change === true,
            status: item.status,
            requested_at: item.requested_at || '',
            decided_at: item.decided_at || '',
            decided_by: item.decided_by || '',
          })),
      });
    }

    if (action === 'passwordDecision') {
      const admin = await requireAdmin(services, body.token);
      if (!admin) {
        return Response.json({ error: 'انتهت الجلسة، سجّل دخول من جديد.' }, { status: 401 });
      }
      if (adminGroup(admin) !== OWNER_GROUP) {
        return Response.json({ error: 'الموافقة على كلمة السر لمسؤول 3B فقط.' }, { status: 403 });
      }
      const requestId = String(body.request_id || '');
      const request = await services.AdminPasswordRequest
        .get(requestId)
        .catch((error) => (error.status === 404 ? null : Promise.reject(error)));
      if (!request) return Response.json({ error: 'الطلب مش موجود.' }, { status: 404 });
      if (request.status !== 'pending') {
        return Response.json({ error: 'الطلب ده اتحسم بالفعل.' }, { status: 400 });
      }
      const approve = body.approve === true;
      if (approve) {
        const updates: any = { failed_attempts: 0, locked_until_ms: 0 };
        if (request.new_username) {
          const taken = asArray(
            await services.AdminUser.filter({ username: request.new_username }, { limit: 1 })
          )[0];
          if (taken && taken.id !== request.admin_id) {
            return Response.json(
              { error: 'اسم المستخدم الجديد بقى محجوز لحساب تاني، ارفض الطلب واطلب اسم غيره.' },
              { status: 400 }
            );
          }
          updates.username = request.new_username;
        }
        if (request.password_change && request.password_hash) {
          updates.password_hash = request.password_hash;
          updates.salt = request.salt;
        }
        await services.AdminUser.update(request.admin_id, updates);
        // كلمة السر اتغيّرت: كل الأجهزة القديمة بتخرج تاني.
        if (request.password_change) {
          const sessions = asArray(
            await services.AdminSession.filter({ admin_id: request.admin_id }, { limit: 50 })
          );
          await Promise.allSettled(sessions.map((item) => services.AdminSession.delete(item.id)));
        }
      }
      const decidedAt = new Date().toISOString();
      await services.AdminPasswordRequest.update(requestId, {
        status: approve ? 'approved' : 'rejected',
        decided_at: decidedAt,
        decided_by: admin.username || '',
        password_hash: '',
        salt: '',
      });
      await audit(
        services,
        admin,
        approve ? 'password_change_approved' : 'password_change_rejected',
        request.admin_id,
        `${approve ? 'موافقة' : 'رفض'} تغيير بيانات دخول ${request.admin_username || ''} (${request.group || ''})${request.new_username ? ` — اسم جديد: ${request.new_username}` : ''}`
      );
      return Response.json({
        ok: true,
        status: approve ? 'approved' : 'rejected',
        decided_at: decidedAt,
      });
    }

    if (action === 'loginLog') {
      const admin = await requireAdmin(services, body.token);
      if (!admin) {
        return Response.json({ error: 'انتهت الجلسة، سجّل دخول من جديد.' }, { status: 401 });
      }
      // سجل الدخول خاص بكل مسؤول لوحده: بيشوف حساباته هو بس.
      const logs = asArray(
        await services.AdminLoginLog.filter(
          { admin_id: admin.id },
          { sort: '-at_iso', limit: 200 }
        )
      );
      const last = logs.find((item) => item.success === true) || null;
      return Response.json({
        admins: [
          {
            id: admin.id,
            username: admin.username || '',
            group: adminGroup(admin),
            last_login_at: (last && last.at_iso) || '',
            last_device: (last && last.device) || '',
            last_location: (last && last.location) || '',
          },
        ],
        entries: logs.slice(0, 60).map((item) => ({
          id: item.id,
          username: item.admin_username || '',
          group: item.group || '',
          success: item.success === true,
          at_iso: item.at_iso || '',
          device: item.device || '',
          location: item.location || '',
          note: item.note || '',
        })),
      });
    }

    return Response.json({ error: 'طلب غير معروف.' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}