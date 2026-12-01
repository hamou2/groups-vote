import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  hashPassword,
  normalizeCode,
  randomPersonalCode,
  randomRecoveryCode,
  sha256Hex,
  verifyPassword,
} from '../../shared/crypto.ts';
import {
  cleanGender,
  cleanGroup,
  cleanName,
  cleanPhoto,
  forgetSession,
  issueSession,
  nameTaken,
  ownProfile,
  requireParticipant,
} from '../../shared/participantAuth.ts';

const LAST_SEEN_REFRESH_MS = 10 * 60 * 1000;

function asArray(result) {
  if (!result) return [];
  return Array.isArray(result) ? result : result.items || [];
}

// كلمة السر اختيارية: بتفتح الحساب لو كود الاستعادة ضاع.
function cleanPassword(raw) {
  if (raw === undefined || raw === null || raw === '') return { password: '' };
  const password = String(raw);
  if (password.length < 4) return { error: 'كلمة السر قصيرة، اكتب 4 حروف على الأقل.' };
  if (password.length > 64) return { error: 'كلمة السر طويلة جدًا.' };
  return { password };
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const action = body.action;
    const services = base44.asServiceRole.entities;

    if (action === 'register') {
      const name = cleanName(body.full_name);
      if (name.error) return Response.json({ error: name.error }, { status: 400 });
      if (await nameTaken(services, name.name)) {
        return Response.json(
          {
            error:
              'الاسم ده مسجل بالفعل. لو ده حسابك، ادخل بكود الاستعادة أو كلمة السر بدل ما تعمل تسجيل جديد.',
          },
          { status: 409 }
        );
      }
      const gender = cleanGender(body.gender);
      if (gender.error) return Response.json({ error: gender.error }, { status: 400 });
      const group = cleanGroup(body.group);
      if (group.error) return Response.json({ error: group.error }, { status: 400 });

      // The group's admin can close registration once the group is complete.
      const settings = asArray(
        await services.GroupSetting.filter({ group: group.group }, { limit: 1 })
      )[0];
      if (settings && settings.registration_open === false) {
        return Response.json(
          {
            error: `التسجيل في جروب ${group.group} مقفول حاليًا. كلّم مسؤول جروبك لو محتاج حساب.`,
          },
          { status: 403 }
        );
      }
      // Each group's admin shares a join code; without it nobody registers into
      // that group. Groups with no code yet stay open, so old groups still work.
      const expectedCode = normalizeCode(settings && settings.join_code);
      if (expectedCode) {
        const givenCode = normalizeCode(body.group_code);
        if (!givenCode) {
          return Response.json(
            { error: `اكتب كود دخول جروب ${group.group} اللي خدته من المسؤول.` },
            { status: 400 }
          );
        }
        if (givenCode !== expectedCode) {
          return Response.json(
            { error: 'كود دخول الجروب غير صحيح. راجع الكود مع مسؤول جروبك.' },
            { status: 403 }
          );
        }
      }
      const photo = cleanPhoto(body.photo_url);
      if (photo.error) return Response.json({ error: photo.error }, { status: 400 });
      const password = cleanPassword(body.password);
      if (password.error) return Response.json({ error: password.error }, { status: 400 });

      // The code is kept on the profile so its owner (and the admin) can always
      // read it back; only the owner's own responses ever include it.
      const recoveryCode = randomRecoveryCode();
      const personalCode = randomPersonalCode();
      const payload = {
        full_name: name.name,
        gender: gender.gender,
        group: group.group,
        photo_url: photo.photo_url,
        personal_code: personalCode,
        recovery_code: recoveryCode,
        last_seen_at: new Date().toISOString(),
      };
      if (password.password) {
        const hashed = await hashPassword(password.password);
        payload.password_salt = hashed.salt;
        payload.password_hash = hashed.hash;
      }

      const participant = await services.Participant.create(payload);

      const recoveryHash = await sha256Hex(normalizeCode(recoveryCode));
      const token = await issueSession(services, participant.id, recoveryHash);

      return Response.json({
        token,
        recovery_code: recoveryCode,
        participant: ownProfile({ ...participant, recovery_code: recoveryCode, personal_code: personalCode }),
      });
    }

    if (action === 'restore') {
      const participant = await requireParticipant(services, body.token);
      if (!participant) return Response.json({ participant: null });
      // Recorded at most every ten minutes so a crowd opening the app at once
      // does not turn every page load into a write.
      const lastSeen = Date.parse(participant.last_seen_at || '');
      if (!Number.isFinite(lastSeen) || Date.now() - lastSeen > LAST_SEEN_REFRESH_MS) {
        await services.Participant.update(participant.id, { last_seen_at: new Date().toISOString() });
      }
      return Response.json({ participant: ownProfile(participant) });
    }

    if (action === 'recover') {
      const code = normalizeCode(body.recovery_code);
      if (code.length < 6) {
        return Response.json({ error: 'كود الاستعادة غير صحيح.' }, { status: 400 });
      }
      const hash = await sha256Hex(code);
      const found = asArray(
        await services.ParticipantSession.filter({ recovery_code_hash: hash }, { limit: 1 })
      )[0];
      if (!found) return Response.json({ error: 'كود الاستعادة غير صحيح.' }, { status: 400 });
      const participant = await services.Participant
        .get(found.participant_id)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!participant || participant.deleted_at) {
        return Response.json({ error: 'كود الاستعادة غير صحيح.' }, { status: 400 });
      }

      const token = await issueSession(services, participant.id, '');
      await services.Participant.update(participant.id, { last_seen_at: new Date().toISOString() });
      return Response.json({ token, participant: ownProfile(participant) });
    }

    if (action === 'loginWithPassword') {
      const name = cleanName(body.full_name);
      if (name.error) return Response.json({ error: name.error }, { status: 400 });
      const password = String(body.password || '');
      if (!password) return Response.json({ error: 'اكتب كلمة السر.' }, { status: 400 });

      let candidates = asArray(
        await services.Participant.filter({ full_name: name.name }, { limit: 50 })
      );
      if (!candidates.length) {
        const all = asArray(await services.Participant.filter({}, { limit: 200 }));
        const wanted = name.name.toLowerCase();
        candidates = all.filter(
          (p) => String(p.full_name || '').trim().toLowerCase() === wanted
        );
      }

      const withPassword = candidates.filter(
        (p) => !p.deleted_at && p.password_hash && p.password_salt
      );
      for (const candidate of withPassword) {
        const ok = await verifyPassword(password, candidate.password_salt, candidate.password_hash);
        if (!ok) continue;
        const token = await issueSession(services, candidate.id, '');
        await services.Participant.update(candidate.id, {
          last_seen_at: new Date().toISOString(),
        });
        return Response.json({ token, participant: ownProfile(candidate) });
      }

      return Response.json({ error: 'الاسم أو كلمة السر غير صحيحة.' }, { status: 400 });
    }

    if (action === 'updateProfile') {
      const participant = await requireParticipant(services, body.token);
      if (!participant) {
        return Response.json({ error: 'انتهت الجلسة، سجّل بياناتك من جديد.' }, { status: 401 });
      }
      const name = cleanName(body.full_name);
      if (name.error) return Response.json({ error: name.error }, { status: 400 });
      if (await nameTaken(services, name.name, participant.id)) {
        return Response.json({ error: 'الاسم ده مستخدم في حساب تاني، اختار اسم مختلف.' }, { status: 409 });
      }
      const gender = cleanGender(body.gender);
      if (gender.error) return Response.json({ error: gender.error }, { status: 400 });
      const group = cleanGroup(body.group);
      if (group.error) return Response.json({ error: group.error }, { status: 400 });
      const photo = cleanPhoto(body.photo_url);
      if (photo.error) return Response.json({ error: photo.error }, { status: 400 });

      const updated = await services.Participant.update(participant.id, {
        full_name: name.name,
        gender: gender.gender,
        group: group.group,
        photo_url: photo.photo_url,
        last_seen_at: new Date().toISOString(),
      });
      await forgetSession(body.token);
      return Response.json({ participant: ownProfile(updated) });
    }

    if (action === 'deleteAccount') {
      const participant = await requireParticipant(services, body.token);
      if (!participant) {
        return Response.json({ error: 'انتهت الجلسة، سجّل بياناتك من جديد.' }, { status: 401 });
      }

      // Everything tied to the account goes with it: the profile, every signed-in
      // device, and the seats held in each poll so they are freed again.
      const reservations = asArray(
        await services.Reservation.filter({ participant_id: participant.id }, { limit: 500 })
      );
      await Promise.allSettled(reservations.map((r) => services.Reservation.delete(r.id)));

      const sessions = asArray(
        await services.ParticipantSession.filter({ participant_id: participant.id }, { limit: 50 })
      );
      await Promise.allSettled(sessions.map((s) => services.ParticipantSession.delete(s.id)));

      await services.Participant.delete(participant.id);
      await forgetSession(body.token);
      return Response.json({ deleted: true });
    }

    if (action === 'rotateRecovery') {
      const participant = await requireParticipant(services, body.token);
      if (!participant) {
        return Response.json({ error: 'انتهت الجلسة، سجّل بياناتك من جديد.' }, { status: 401 });
      }
      const code = randomRecoveryCode();
      const hash = await sha256Hex(normalizeCode(code));
      await services.Participant.update(participant.id, { recovery_code: code });
      await services.ParticipantSession.update(participant.session_id, { recovery_code_hash: hash });
      // So the next profile load reads the new code instead of the cached one.
      await forgetSession(body.token);
      return Response.json({ recovery_code: code });
    }

    return Response.json({ error: 'طلب غير معروف.' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}