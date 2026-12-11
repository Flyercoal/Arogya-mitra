import { Router } from 'express';
import crypto from 'node:crypto';
import { one, all, run, tx, todayStr, nowHM, addDays } from '../db.js';
import { hashPassword, verifyPassword, createSession, makeReferralCode, requireAuth, publicUser, bad, notFound, HttpError } from '../auth.js';
import { notifyUser, notify } from '../notify.js';
import { emailEnabled, sendEmail } from '../email.js';
import { PLANS, PREMIUM_PRICE, computeSlots } from './public.js';
import { LANGUAGES } from '../symptoms.js';
import { VITAL_KINDS, VITAL_META, VITAL_RANGES, SUGAR_CONTEXTS, vitalOut } from '../vitals.js';

const r = Router();
const isPremium = (u) => !!(u.premium_until && u.premium_until >= todayStr());
const requirePremium = (req, _res, next) => {
  if (!isPremium(req.user)) throw new HttpError(402, 'This is a Premium feature (₹149/year). Refer a family member for a free trial.');
  next();
};
const phoneOk = (p) => /^\d{10}$/.test(String(p || '').replace(/\D/g, '').slice(-10));
const normPhone = (p) => String(p || '').replace(/\D/g, '').slice(-10);

// ---- Sign-up OTP (by email) -------------------------------------------------------
// A 6-digit code proves the person owns the email address they sign up with. With a
// Brevo key it is emailed (free tier, any address); without one (laptop / tests) the
// code is returned and shown on screen, labelled as a demo code.
// OTP_REQUIRED=off turns the check off.
const OTP_REQUIRED = process.env.OTP_REQUIRED !== 'off';
const OTP_TTL_MS = 10 * 60_000;
const OTP_RESEND_MS = 30_000;
const OTP_MAX_TRIES = 5;
const otpHash = (email, code) => crypto.createHash('sha256').update(`${email}:${code}:arogyamitra-otp`).digest('hex');
const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e || '').trim());
const normEmail = (e) => String(e || '').trim().toLowerCase();

r.post('/auth/otp', async (req, res) => {
  const { phone, email } = req.body || {};
  if (!phoneOk(phone)) throw bad('Please enter a valid 10-digit mobile number.');
  if (!emailOk(email)) throw bad('Please enter a valid email address.');
  const ph = normPhone(phone);
  const em = normEmail(email);
  if (one('SELECT id FROM users WHERE phone = ?', ph)) throw bad('This mobile number is already registered. Please log in.');
  if (one('SELECT id FROM users WHERE lower(email) = ?', em)) throw bad('This email is already used by another account.');
  const now = Date.now();
  const prev = one('SELECT sent_at FROM signup_otps WHERE email = ?', em);
  if (prev && now - prev.sent_at < OTP_RESEND_MS) {
    throw new HttpError(429, `Please wait ${Math.ceil((OTP_RESEND_MS - (now - prev.sent_at)) / 1000)} seconds before asking for a new OTP.`);
  }
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  run(`INSERT INTO signup_otps (email, code_hash, expires_at, attempts, sent_at) VALUES (?,?,?,0,?)
       ON CONFLICT(email) DO UPDATE SET code_hash=excluded.code_hash, expires_at=excluded.expires_at, attempts=0, sent_at=excluded.sent_at`,
    em, otpHash(em, code), now + OTP_TTL_MS, now);
  if (!emailEnabled) return res.json({ ok: true, expires_in: OTP_TTL_MS / 1000, channel: 'demo', demo_code: code });
  try {
    await sendEmail(em, `${code} is your ArogyaMitra sign-up code`,
      `Your ArogyaMitra sign-up code is ${code}.\nIt is valid for 10 minutes. Do not share it with anyone.\n\nIf you did not try to sign up, ignore this email.`,
      `<div style="font-family:Arial,sans-serif;max-width:420px">
        <h2 style="color:#0e4a3f;margin:0 0 8px">ArogyaMitra</h2>
        <p>Your sign-up code is:</p>
        <p style="font-size:32px;font-weight:bold;letter-spacing:6px;margin:8px 0;color:#0e4a3f">${code}</p>
        <p>It is valid for 10 minutes. Do not share it with anyone.</p>
        <p style="color:#777;font-size:12px">If you did not try to sign up, you can ignore this email.</p></div>`);
  } catch (e) {
    console.error('[otp] email:', e.message);
    run('DELETE FROM signup_otps WHERE email = ?', em);
    throw new HttpError(502, 'Could not send the OTP email right now. Please try again in a minute.');
  }
  res.json({ ok: true, expires_in: OTP_TTL_MS / 1000, channel: 'email' });
});

function checkOtp(em, code) {
  const row = one('SELECT * FROM signup_otps WHERE email = ?', em);
  if (!row) throw bad('Please tap "Send OTP" first.');
  if (row.expires_at < Date.now()) throw bad('This OTP has expired. Please ask for a new one.');
  if (row.attempts >= OTP_MAX_TRIES) throw bad('Too many wrong tries. Please ask for a new OTP.');
  const c = String(code || '').trim();
  if (!/^\d{6}$/.test(c) || otpHash(em, c) !== row.code_hash) {
    run('UPDATE signup_otps SET attempts = attempts + 1 WHERE email = ?', em);
    const left = OTP_MAX_TRIES - row.attempts - 1;
    throw bad(left > 0 ? `Wrong OTP. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'Too many wrong tries. Please ask for a new OTP.');
  }
}

// ---- Auth -------------------------------------------------------------------
r.post('/auth/register', (req, res) => {
  const { name, phone, email, password, role = 'patient', lang = 'en', referral_code, otp } = req.body || {};
  if (!name || String(name).trim().length < 2) throw bad('Please enter your name.');
  if (!phoneOk(phone)) throw bad('Please enter a valid 10-digit mobile number.');
  if (OTP_REQUIRED && !emailOk(email)) throw bad('Please enter a valid email address.');
  if (!password || String(password).length < 6) throw bad('Password must be at least 6 characters.');
  if (!['patient', 'clinic'].includes(role)) throw bad('Invalid account type.');
  const ph = normPhone(phone);
  const em = emailOk(email) ? normEmail(email) : null;
  if (one('SELECT id FROM users WHERE phone = ?', ph)) throw bad('This mobile number is already registered. Please log in.');
  if (em && one('SELECT id FROM users WHERE lower(email) = ?', em)) throw bad('This email is already used by another account.');
  if (OTP_REQUIRED) checkOtp(em, otp);

  const user = tx(() => {
    let referrer = null;
    if (referral_code) {
      referrer = one('SELECT * FROM users WHERE referral_code = ?', String(referral_code).trim().toUpperCase());
      if (!referrer) throw bad('Referral code not found.');
    }
    const trialUntil = referrer ? addDays(todayStr(), 30) : null;
    const id = Number(run(
      `INSERT INTO users (name, phone, email, password_hash, role, lang, referral_code, referred_by, premium_until) VALUES (?,?,?,?,?,?,?,?,?)`,
      String(name).trim(), ph, em, hashPassword(String(password)), role, LANGUAGES.includes(lang) ? lang : 'en',
      makeReferralCode(name), referrer?.id ?? null, trialUntil
    ).lastInsertRowid);
    if (role === 'patient') run(`INSERT INTO family_members (user_id, name, relation) VALUES (?,?,'self')`, id, String(name).trim());
    if (referrer) {
      // Referral beats: both sides unlock a 30-day premium trial.
      const base = referrer.premium_until && referrer.premium_until > todayStr() ? referrer.premium_until : todayStr();
      run('UPDATE users SET premium_until = ? WHERE id = ?', addDays(base, 30), referrer.id);
    }
    run('INSERT INTO consents (user_id, kind, granted) VALUES (?,?,1)', id, 'terms_privacy');
    if (em) run('DELETE FROM signup_otps WHERE email = ?', em); // one use only
    return one('SELECT * FROM users WHERE id = ?', id);
  });
  notify(user.id, 'in_app', `Welcome to ArogyaMitra, ${user.name}!`).catch(() => {});
  res.status(201).json({ token: createSession(user.id), user: publicUser(user) });
});

r.post('/auth/login', (req, res) => {
  const { phone, password } = req.body || {};
  const u = one('SELECT * FROM users WHERE phone = ?', normPhone(phone));
  if (!u || !verifyPassword(String(password || ''), u.password_hash)) throw new HttpError(401, 'Wrong mobile number or password.');
  res.json({ token: createSession(u.id), user: publicUser(u) });
});

r.post('/auth/logout', requireAuth, (req, res) => {
  run('DELETE FROM sessions WHERE token = ?', req.token);
  res.json({ ok: true });
});

// ---- Profile, privacy ---------------------------------------------------------
r.get('/me', requireAuth, (req, res) => {
  const referrals = one('SELECT COUNT(*) n FROM users WHERE referred_by = ?', req.user.id).n;
  const clinic = req.user.role === 'clinic' ? one('SELECT id, name, status FROM clinics WHERE owner_user_id = ?', req.user.id) : null;
  res.json({ user: publicUser(req.user), referrals, clinic });
});

r.patch('/me', requireAuth, (req, res) => {
  const b = req.body || {};
  const u = req.user;
  const next = {
    name: b.name !== undefined ? String(b.name).trim() || u.name : u.name,
    email: b.email !== undefined ? String(b.email).trim() || null : u.email,
    lang: b.lang && LANGUAGES.includes(b.lang) ? b.lang : u.lang,
    large_text: b.large_text !== undefined ? (b.large_text ? 1 : 0) : u.large_text,
    sms_reminders: b.sms_reminders !== undefined ? (b.sms_reminders ? 1 : 0) : u.sms_reminders,
    whatsapp_opt_in: b.whatsapp_opt_in !== undefined ? (b.whatsapp_opt_in ? 1 : 0) : u.whatsapp_opt_in,
    ai_consent: b.ai_consent !== undefined ? (b.ai_consent ? 1 : 0) : u.ai_consent,
  };
  run(`UPDATE users SET name=?, email=?, lang=?, large_text=?, sms_reminders=?, whatsapp_opt_in=?, ai_consent=? WHERE id=?`,
    next.name, next.email, next.lang, next.large_text, next.sms_reminders, next.whatsapp_opt_in, next.ai_consent, u.id);
  for (const k of ['ai_consent', 'sms_reminders', 'whatsapp_opt_in']) {
    if (b[k] !== undefined && (b[k] ? 1 : 0) !== u[k]) run('INSERT INTO consents (user_id, kind, granted) VALUES (?,?,?)', u.id, k, b[k] ? 1 : 0);
  }
  if (b.password) {
    if (String(b.password).length < 6) throw bad('Password must be at least 6 characters.');
    run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(String(b.password)), u.id);
  }
  res.json({ user: publicUser(one('SELECT * FROM users WHERE id = ?', u.id)) });
});

// DPDP Act 2023: right to access and right to erasure.
r.get('/me/export', requireAuth, (req, res) => {
  const id = req.user.id;
  res.setHeader('Content-Disposition', 'attachment; filename="arogyamitra-my-data.json"');
  res.json({
    exported_at: new Date().toISOString(),
    profile: publicUser(req.user),
    family: all('SELECT * FROM family_members WHERE user_id = ?', id),
    bookings: all('SELECT * FROM bookings WHERE user_id = ?', id),
    reminders: all('SELECT * FROM reminders WHERE user_id = ?', id),
    dose_logs: all('SELECT d.* FROM dose_logs d JOIN reminders r ON r.id = d.reminder_id WHERE r.user_id = ?', id),
    health_records: all('SELECT * FROM health_records WHERE user_id = ?', id),
    vitals: all('SELECT * FROM vitals WHERE user_id = ? ORDER BY measured_at', id),
    consents: all('SELECT * FROM consents WHERE user_id = ?', id),
    notifications: all('SELECT * FROM notifications WHERE user_id = ?', id),
  });
});

r.delete('/me', requireAuth, (req, res) => {
  if (req.user.role === 'admin') throw bad('Admin accounts cannot be self-deleted.');
  run('DELETE FROM users WHERE id = ?', req.user.id);
  res.json({ ok: true, message: 'Your account and personal data have been deleted.' });
});

r.get('/notifications', requireAuth, (req, res) => {
  res.json({ notifications: all('SELECT id, channel, body, status, provider, created_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50', req.user.id) });
});

// ---- Family -------------------------------------------------------------------
r.get('/family', requireAuth, (req, res) => {
  res.json({ members: all('SELECT * FROM family_members WHERE user_id = ? ORDER BY id', req.user.id) });
});
r.post('/family', requireAuth, (req, res) => {
  const { name, relation = 'other', age, gender } = req.body || {};
  if (!name) throw bad('Name is required.');
  const id = run('INSERT INTO family_members (user_id, name, relation, age, gender) VALUES (?,?,?,?,?)',
    req.user.id, String(name).trim(), relation, age ? Number(age) : null, gender || null).lastInsertRowid;
  res.status(201).json({ member: one('SELECT * FROM family_members WHERE id = ?', id) });
});
r.delete('/family/:id', requireAuth, (req, res) => {
  const m = one('SELECT * FROM family_members WHERE id = ? AND user_id = ?', req.params.id, req.user.id);
  if (!m) throw notFound();
  if (m.relation === 'self') throw bad('You cannot remove yourself.');
  run('DELETE FROM family_members WHERE id = ?', m.id);
  res.json({ ok: true });
});

// ---- Caregiver-shared access --------------------------------------------------
r.get('/caregivers', requireAuth, (req, res) => {
  const mine = all(`SELECT c.id, u.name, u.phone FROM caregivers c JOIN users u ON u.id = c.caregiver_id WHERE c.owner_id = ?`, req.user.id);
  const caringFor = all(`SELECT c.id, u.id user_id, u.name FROM caregivers c JOIN users u ON u.id = c.owner_id WHERE c.caregiver_id = ?`, req.user.id);
  res.json({ caregivers: mine.map((m) => ({ ...m, phone: '******' + m.phone.slice(-4) })), caring_for: caringFor });
});
r.post('/caregivers', requireAuth, (req, res) => {
  const cg = one('SELECT id, name FROM users WHERE phone = ?', normPhone(req.body?.phone));
  if (!cg) throw bad('No ArogyaMitra account with that number. Ask them to sign up first.');
  if (cg.id === req.user.id) throw bad('You cannot add yourself.');
  try { run('INSERT INTO caregivers (owner_id, caregiver_id) VALUES (?,?)', req.user.id, cg.id); } catch { throw bad('Already added.'); }
  run('INSERT INTO consents (user_id, kind, granted) VALUES (?,?,1)', req.user.id, `caregiver_share:${cg.id}`);
  notify(cg.id, 'in_app', `${req.user.name} shared their reminders and appointments with you on ArogyaMitra.`).catch(() => {});
  res.status(201).json({ ok: true });
});
r.delete('/caregivers/:id', requireAuth, (req, res) => {
  const c = one('SELECT * FROM caregivers WHERE id = ? AND (owner_id = ? OR caregiver_id = ?)', req.params.id, req.user.id, req.user.id);
  if (!c) throw notFound();
  run('DELETE FROM caregivers WHERE id = ?', c.id);
  run('INSERT INTO consents (user_id, kind, granted) VALUES (?,?,0)', c.owner_id, `caregiver_share:${c.caregiver_id}`);
  res.json({ ok: true });
});
r.get('/caregivers/:ownerId/overview', requireAuth, (req, res) => {
  const link = one('SELECT * FROM caregivers WHERE owner_id = ? AND caregiver_id = ?', req.params.ownerId, req.user.id);
  if (!link) throw new HttpError(403, 'This person has not shared their data with you.');
  const owner = one('SELECT id, name FROM users WHERE id = ?', link.owner_id);
  res.json({
    owner,
    today: todaysDoses(owner.id),
    adherence: adherence(owner.id, 7),
    vitals: latestVitals(owner.id, 30),
    upcoming: all(`SELECT b.id, b.date, b.time, b.patient_name, b.mode, c.name clinic_name, c.address FROM bookings b JOIN clinics c ON c.id=b.clinic_id
      WHERE b.user_id = ? AND b.status='confirmed' AND b.date >= ? ORDER BY b.date, b.time`, owner.id, todayStr()),
  });
});

// ---- Bookings -----------------------------------------------------------------
const bookingSelect = `SELECT b.*, c.name clinic_name, c.address clinic_address, c.phone clinic_phone, c.specialty, c.lat, c.lng
  FROM bookings b JOIN clinics c ON c.id = b.clinic_id`;

r.get('/bookings', requireAuth, (req, res) => {
  res.json({ bookings: all(`${bookingSelect} WHERE b.user_id = ? ORDER BY b.date DESC, b.time DESC`, req.user.id) });
});

r.post('/bookings', requireAuth, async (req, res) => {
  const { clinic_id, date, time, member_id, mode = 'in_person', reason } = req.body || {};
  const clinic = one(`SELECT * FROM clinics WHERE id = ? AND status = 'verified'`, clinic_id);
  if (!clinic) throw bad('Clinic not available for booking.');
  const { open, slots, reason: closed } = computeSlots(clinic, String(date));
  if (!open) throw bad(closed);
  const slot = slots.find((s) => s.time === time);
  if (!slot) throw bad('That time is not a valid slot.');
  if (!slot.available) throw new HttpError(409, 'Sorry, that slot was just taken. Please pick another.');
  if (mode === 'video' && !clinic.video_consult) throw bad('This clinic does not offer video consults.');
  let member = null;
  if (member_id) {
    member = one('SELECT * FROM family_members WHERE id = ? AND user_id = ?', member_id, req.user.id);
    if (!member) throw bad('Family member not found.');
  }
  const fee = PLANS[clinic.plan]?.booking_fee ?? 25;
  // [EXTERNAL — no key] Jitsi Meet public rooms for video consults.
  const videoLink = mode === 'video' ? `https://meet.jit.si/ArogyaMitra-${clinic.id}-${crypto.randomBytes(6).toString('hex')}` : null;
  let id;
  try {
    id = run(`INSERT INTO bookings (clinic_id, user_id, member_id, patient_name, date, time, mode, reason, booking_fee, video_link)
      VALUES (?,?,?,?,?,?,?,?,?,?)`, clinic.id, req.user.id, member?.id ?? null, member?.name || req.user.name, date, time, mode,
      reason ? String(reason).slice(0, 300) : null, fee, videoLink).lastInsertRowid;
  } catch {
    // UNIQUE slot index fired — someone else got there first.
    throw new HttpError(409, 'Sorry, that slot was just taken. Please pick another.');
  }
  const b = one(`${bookingSelect} WHERE b.id = ?`, id);
  const when = new Date(`${date}T${time}:00`).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  await notifyUser(req.user.id,
    `ArogyaMitra: Booking #${b.id} confirmed for ${b.patient_name} at ${clinic.name}, ${when}. ${mode === 'video' ? `Video link: ${videoLink}` : `Address: ${clinic.address}`}. Emergencies: call 112.`);
  res.status(201).json({ booking: b });
});

r.post('/bookings/:id/cancel', requireAuth, async (req, res) => {
  const b = one(`${bookingSelect} WHERE b.id = ? AND b.user_id = ?`, req.params.id, req.user.id);
  if (!b) throw notFound();
  if (b.status !== 'confirmed') throw bad('Only upcoming bookings can be cancelled.');
  run(`UPDATE bookings SET status='cancelled' WHERE id = ?`, b.id);
  await notifyUser(req.user.id, `ArogyaMitra: Booking #${b.id} at ${b.clinic_name} on ${b.date} ${b.time} is cancelled.`, { whatsapp: false });
  res.json({ ok: true });
});

r.post('/bookings/:id/rate', requireAuth, (req, res) => {
  const b = one('SELECT * FROM bookings WHERE id = ? AND user_id = ?', req.params.id, req.user.id);
  if (!b) throw notFound();
  if (b.status !== 'completed') throw bad('You can rate a clinic after your visit is completed.');
  if (b.rated) throw bad('Already rated.');
  const stars = Math.max(1, Math.min(5, parseInt(req.body?.stars, 10) || 0));
  tx(() => {
    run('INSERT INTO ratings (booking_id, clinic_id, user_id, stars, comment) VALUES (?,?,?,?,?)', b.id, b.clinic_id, req.user.id, stars, req.body?.comment ? String(req.body.comment).slice(0, 300) : null);
    run('UPDATE bookings SET rated = 1 WHERE id = ?', b.id);
    run('UPDATE clinics SET rating_sum = rating_sum + ?, rating_count = rating_count + 1 WHERE id = ?', stars, b.clinic_id);
  });
  res.json({ ok: true });
});

// ---- Medicine reminders ---------------------------------------------------------
function remOut(r) {
  return { ...r, times: JSON.parse(r.times), active: !!r.active };
}

export function todaysDoses(userId, date = todayStr()) {
  const rems = all(`SELECT r.*, f.name member_name FROM reminders r LEFT JOIN family_members f ON f.id = r.member_id
    WHERE r.user_id = ? AND r.active = 1 AND r.start_date <= ? AND (r.end_date IS NULL OR r.end_date >= ?)`, userId, date, date);
  const logs = all(`SELECT d.* FROM dose_logs d JOIN reminders r ON r.id = d.reminder_id WHERE r.user_id = ? AND d.date = ?`, userId, date);
  const now = nowHM();
  const doses = [];
  for (const r of rems) {
    for (const t of JSON.parse(r.times)) {
      const log = logs.find((l) => l.reminder_id === r.id && l.time === t);
      let status = log?.status || 'pending';
      if (status === 'snoozed' && log.snooze_until && log.snooze_until <= new Date().toISOString()) status = 'due';
      else if (status === 'pending' && date === todayStr() && t <= now) status = 'due';
      doses.push({ reminder_id: r.id, medicine: r.medicine, dose: r.dose, meal: r.meal, member_name: r.member_name, notes: r.notes, date, time: t, status, snooze_until: log?.snooze_until || null });
    }
  }
  return doses.sort((a, b) => a.time.localeCompare(b.time));
}

export function adherence(userId, days = 7) {
  const today = todayStr();
  const out = [];
  let taken = 0;
  let scheduled = 0;
  for (let i = days - 1; i >= 0; i--) {
    const date = addDays(today, -i);
    const doses = todaysDoses(userId, date).filter((d) => date < today || d.time <= nowHM());
    const t = doses.filter((d) => d.status === 'taken').length;
    out.push({ date, taken: t, scheduled: doses.length });
    taken += t;
    scheduled += doses.length;
  }
  return { days: out, taken, scheduled, rate: scheduled ? Math.round((taken / scheduled) * 100) : null };
}

r.get('/reminders', requireAuth, (req, res) => {
  res.json({ reminders: all(`SELECT r.*, f.name member_name FROM reminders r LEFT JOIN family_members f ON f.id = r.member_id WHERE r.user_id = ? ORDER BY r.active DESC, r.id DESC`, req.user.id).map(remOut) });
});
r.get('/reminders/today', requireAuth, (req, res) => {
  res.json({ date: todayStr(), doses: todaysDoses(req.user.id) });
});
r.get('/reminders/adherence', requireAuth, (req, res) => {
  res.json(adherence(req.user.id, Math.min(30, parseInt(req.query.days, 10) || 7)));
});

function validateReminder(b) {
  const times = Array.isArray(b.times) ? b.times.filter((t) => /^\d{2}:\d{2}$/.test(t)) : [];
  if (!b.medicine) throw bad('Medicine name is required.');
  if (!times.length) throw bad('Add at least one time (HH:MM).');
  if (!['before', 'after', 'with', 'any'].includes(b.meal || 'after')) throw bad('Invalid meal context.');
  return [...new Set(times)].sort();
}

r.post('/reminders', requireAuth, (req, res) => {
  const b = req.body || {};
  const times = validateReminder(b);
  if (b.member_id && !one('SELECT id FROM family_members WHERE id = ? AND user_id = ?', b.member_id, req.user.id)) throw bad('Family member not found.');
  const id = run(`INSERT INTO reminders (user_id, member_id, medicine, dose, meal, times, start_date, end_date, notes) VALUES (?,?,?,?,?,?,?,?,?)`,
    req.user.id, b.member_id || null, String(b.medicine).trim(), b.dose || null, b.meal || 'after', JSON.stringify(times),
    b.start_date || todayStr(), b.end_date || null, b.notes || null).lastInsertRowid;
  res.status(201).json({ reminder: remOut(one('SELECT * FROM reminders WHERE id = ?', id)) });
});

r.patch('/reminders/:id', requireAuth, (req, res) => {
  const cur = one('SELECT * FROM reminders WHERE id = ? AND user_id = ?', req.params.id, req.user.id);
  if (!cur) throw notFound();
  const b = { ...remOut(cur), ...req.body };
  const times = validateReminder(b);
  run(`UPDATE reminders SET member_id=?, medicine=?, dose=?, meal=?, times=?, start_date=?, end_date=?, notes=?, active=? WHERE id=?`,
    b.member_id || null, b.medicine, b.dose || null, b.meal, JSON.stringify(times), b.start_date, b.end_date || null, b.notes || null, b.active ? 1 : 0, cur.id);
  res.json({ reminder: remOut(one('SELECT * FROM reminders WHERE id = ?', cur.id)) });
});

r.delete('/reminders/:id', requireAuth, (req, res) => {
  const n = run('DELETE FROM reminders WHERE id = ? AND user_id = ?', req.params.id, req.user.id).changes;
  if (!n) throw notFound();
  res.json({ ok: true });
});

r.post('/reminders/:id/log', requireAuth, (req, res) => {
  const rem = one('SELECT * FROM reminders WHERE id = ? AND user_id = ?', req.params.id, req.user.id);
  if (!rem) throw notFound();
  const { time, status, snooze_minutes = 10 } = req.body || {};
  const date = req.body?.date || todayStr();
  if (!JSON.parse(rem.times).includes(time)) throw bad('Unknown dose time.');
  if (!['taken', 'skipped', 'snoozed'].includes(status)) throw bad('Invalid status.');
  const until = status === 'snoozed' ? new Date(Date.now() + Math.min(120, Number(snooze_minutes)) * 60000).toISOString() : null;
  run(`INSERT INTO dose_logs (reminder_id, date, time, status, snooze_until) VALUES (?,?,?,?,?)
       ON CONFLICT(reminder_id, date, time) DO UPDATE SET status=excluded.status, snooze_until=excluded.snooze_until, logged_at=datetime('now')`,
    rem.id, date, time, status, until);
  res.json({ ok: true, snooze_until: until });
});

// ---- Vitals tracker -----------------------------------------------------------------
const vitalSelect = `SELECT v.*, f.name member_name FROM vitals v LEFT JOIN family_members f ON f.id = v.member_id`;

/** Most recent reading of each kind for each family member, from the last `days` days. */
export function latestVitals(userId, days = 30) {
  const seen = new Set();
  const out = [];
  for (const v of all(`${vitalSelect} WHERE v.user_id = ? AND v.measured_at >= ? ORDER BY v.measured_at DESC, v.id DESC`, userId, addDays(todayStr(), -days))) {
    const k = `${v.member_id}:${v.kind}`;
    if (!seen.has(k)) { seen.add(k); out.push(vitalOut(v)); }
  }
  return out;
}

r.get('/vitals', requireAuth, (req, res) => {
  const self = one(`SELECT id FROM family_members WHERE user_id = ? AND relation = 'self'`, req.user.id);
  const memberId = req.query.member_id ? Number(req.query.member_id) : self?.id;
  if (memberId && !one('SELECT id FROM family_members WHERE id = ? AND user_id = ?', memberId, req.user.id)) throw bad('Family member not found.');
  const days = Math.min(365, Math.max(1, parseInt(req.query.days, 10) || 90));
  const readings = all(`${vitalSelect} WHERE v.user_id = ? AND v.member_id IS ? AND v.measured_at >= ? ORDER BY v.measured_at DESC, v.id DESC`,
    req.user.id, memberId ?? null, addDays(todayStr(), -days)).map(vitalOut);
  const latest = {};
  for (const v of readings) if (!latest[v.kind]) latest[v.kind] = v;
  res.json({ member_id: memberId ?? null, days, readings, latest, kinds: VITAL_KINDS, meta: VITAL_META, ranges: VITAL_RANGES });
});

r.post('/vitals', requireAuth, async (req, res) => {
  const b = req.body || {};
  if (!VITAL_KINDS.includes(b.kind)) throw bad('Choose what you measured.');
  const meta = VITAL_META[b.kind];
  const v1 = Number(b.value1);
  const v2 = meta.two ? Number(b.value2) : null;
  if (!Number.isFinite(v1) || v1 < meta.min[0] || v1 > meta.max[0]) throw bad(`Enter a ${meta.label.toLowerCase()} value between ${meta.min[0]} and ${meta.max[0]} ${meta.unit}.`);
  if (meta.two) {
    if (!Number.isFinite(v2) || v2 < meta.min[1] || v2 > meta.max[1]) throw bad('Enter both numbers, e.g. 120 / 80.');
    if (v2 >= v1) throw bad('The first (top) number should be higher than the second.');
  }
  const context = b.kind === 'sugar' ? (SUGAR_CONTEXTS.includes(b.context) ? b.context : 'random') : null;
  const measuredAt = b.measured_at ? String(b.measured_at).replace('T', ' ').slice(0, 16) : `${todayStr()} ${nowHM()}`;
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(measuredAt)) throw bad('Invalid date/time.');
  if (measuredAt.slice(0, 10) > todayStr()) throw bad('The date cannot be in the future.');
  let member = b.member_id ? one('SELECT * FROM family_members WHERE id = ? AND user_id = ?', b.member_id, req.user.id)
    : one(`SELECT * FROM family_members WHERE user_id = ? AND relation = 'self'`, req.user.id);
  if (b.member_id && !member) throw bad('Family member not found.');
  const round = (x) => Math.round(x * 10) / 10;
  const id = run('INSERT INTO vitals (user_id, member_id, kind, value1, value2, context, measured_at, notes) VALUES (?,?,?,?,?,?,?,?)',
    req.user.id, member?.id ?? null, b.kind, round(v1), v2 == null ? null : round(v2), context, measuredAt, b.notes ? String(b.notes).slice(0, 300) : null).lastInsertRowid;
  const reading = vitalOut(one(`${vitalSelect} WHERE v.id = ?`, id));

  // Out-of-range readings are shared with the people this user chose as caregivers.
  if (['high', 'low', 'urgent'].includes(reading.level)) {
    const who = member && member.relation !== 'self' ? `${member.name} (${req.user.name}'s family)` : req.user.name;
    const msg = `ArogyaMitra: ${who} logged ${meta.label.toLowerCase()} ${reading.display} — ${reading.level.toUpperCase()}. ${reading.note}`;
    for (const c of all('SELECT caregiver_id FROM caregivers WHERE owner_id = ?', req.user.id)) await notify(c.caregiver_id, 'in_app', msg).catch(() => {});
  }
  res.status(201).json({ reading });
});

r.delete('/vitals/:id', requireAuth, (req, res) => {
  const n = run('DELETE FROM vitals WHERE id = ? AND user_id = ?', req.params.id, req.user.id).changes;
  if (!n) throw notFound();
  res.json({ ok: true });
});

// ---- Premium: family health records & calendar ------------------------------------
r.post('/premium/subscribe', requireAuth, (req, res) => {
  // [MOCK PAYMENT] A real build would create a Razorpay/UPI order here.
  const base = isPremium(req.user) ? req.user.premium_until : todayStr();
  const until = addDays(base, 365);
  run('UPDATE users SET premium_until = ? WHERE id = ?', until, req.user.id);
  run('INSERT INTO payments (user_id, kind, item, amount_inr, ref) VALUES (?,?,?,?,?)', req.user.id, 'premium', 'Family Premium (1 year)', PREMIUM_PRICE, 'MOCK-' + crypto.randomBytes(4).toString('hex').toUpperCase());
  res.json({ user: publicUser(one('SELECT * FROM users WHERE id = ?', req.user.id)) });
});

r.get('/records', requireAuth, requirePremium, (req, res) => {
  res.json({ records: all(`SELECT h.*, f.name member_name FROM health_records h LEFT JOIN family_members f ON f.id = h.member_id WHERE h.user_id = ? ORDER BY h.date DESC`, req.user.id) });
});
r.post('/records', requireAuth, requirePremium, (req, res) => {
  const { title, kind = 'note', date, notes, member_id } = req.body || {};
  if (!title) throw bad('Title is required.');
  const id = run('INSERT INTO health_records (user_id, member_id, title, kind, date, notes) VALUES (?,?,?,?,?,?)',
    req.user.id, member_id || null, String(title).slice(0, 120), kind, date || todayStr(), notes ? String(notes).slice(0, 2000) : null).lastInsertRowid;
  res.status(201).json({ record: one('SELECT * FROM health_records WHERE id = ?', id) });
});
r.delete('/records/:id', requireAuth, (req, res) => {
  run('DELETE FROM health_records WHERE id = ? AND user_id = ?', req.params.id, req.user.id);
  res.json({ ok: true });
});

r.get('/calendar', requireAuth, requirePremium, (req, res) => {
  const from = String(req.query.from || todayStr());
  const to = String(req.query.to || addDays(from, 13));
  const days = {};
  for (let d = from; d <= to; d = addDays(d, 1)) days[d] = { date: d, bookings: [], doses: [], records: [] };
  for (const b of all(`${bookingSelect} WHERE b.user_id = ? AND b.date BETWEEN ? AND ? AND b.status != 'cancelled'`, req.user.id, from, to)) days[b.date]?.bookings.push(b);
  for (const h of all('SELECT * FROM health_records WHERE user_id = ? AND date BETWEEN ? AND ?', req.user.id, from, to)) days[h.date]?.records.push(h);
  for (const d of Object.keys(days)) days[d].doses = todaysDoses(req.user.id, d).map(({ medicine, time, member_name, status }) => ({ medicine, time, member_name, status }));
  res.json({ from, to, days: Object.values(days) });
});

// ---- Feedback ------------------------------------------------------------------------
r.post('/nps', requireAuth, (req, res) => {
  const score = parseInt(req.body?.score, 10);
  if (!(score >= 0 && score <= 10)) throw bad('Score must be 0–10.');
  run('INSERT INTO nps (user_id, role, score, comment) VALUES (?,?,?,?)', req.user.id, req.user.role, score, req.body?.comment ? String(req.body.comment).slice(0, 500) : null);
  res.json({ ok: true });
});

export default r;
