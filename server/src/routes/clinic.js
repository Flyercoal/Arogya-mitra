import { Router } from 'express';
import crypto from 'node:crypto';
import { one, all, run, todayStr, addDays } from '../db.js';
import { requireRole, bad, notFound, HttpError } from '../auth.js';
import { SPECIALTIES, LANGUAGES } from '../symptoms.js';
import { PLANS, clinicOut } from './public.js';
import { notifyUser } from '../notify.js';

const r = Router();
r.use(requireRole('clinic'));

const myClinic = (req) => one('SELECT * FROM clinics WHERE owner_user_id = ?', req.user.id);
function needClinic(req) {
  const c = myClinic(req);
  if (!c) throw notFound('Create your clinic profile first.');
  return c;
}
const planRank = { free: 0, basic: 1, pro: 2 };
const needPlan = (c, plan) => {
  if (planRank[c.plan] < planRank[plan]) throw new HttpError(402, `This needs the ${PLANS[plan].label} plan (₹${PLANS[plan].price}/month).`);
};

function readProfile(b, cur = {}) {
  const v = { ...cur, ...b };
  if (!v.name || String(v.name).trim().length < 3) throw bad('Clinic name is required.');
  if (!SPECIALTIES.includes(v.specialty)) throw bad('Choose a valid specialty.');
  const lat = Number(v.lat);
  const lng = Number(v.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw bad('Set the clinic location on the map.');
  const langs = (Array.isArray(v.languages) ? v.languages : String(v.languages || 'en,hi').split(',')).filter((l) => LANGUAGES.includes(l));
  const ins = Array.isArray(v.insurance) ? v.insurance : String(v.insurance || '').split(',').filter(Boolean);
  const days = (Array.isArray(v.days) ? v.days : String(v.days || '1,2,3,4,5,6').split(',')).map(Number).filter((d) => d >= 0 && d <= 6);
  if (!/^\d{2}:\d{2}$/.test(v.open_time || '') || !/^\d{2}:\d{2}$/.test(v.close_time || '') || v.open_time >= v.close_time) throw bad('Opening hours are invalid.');
  const slot = Number(v.slot_minutes);
  if (![10, 15, 20, 30].includes(slot)) throw bad('Slot length must be 10, 15, 20 or 30 minutes.');
  return {
    name: String(v.name).trim(), specialty: v.specialty, doctor_name: v.doctor_name || null, qualifications: v.qualifications || null,
    registration_no: v.registration_no || null, languages: (langs.length ? langs : ['en']).join(','), insurance: ins.join(','),
    address: v.address || null, city: String(v.city || 'Lucknow').trim(), lat, lng, phone: v.phone || null, fee: Math.max(0, parseInt(v.fee, 10) || 0),
    open_time: v.open_time, close_time: v.close_time, slot_minutes: slot, days: days.join(','), video_consult: v.video_consult ? 1 : 0, about: v.about || null,
  };
}

r.get('/me', (req, res) => {
  const c = myClinic(req);
  res.json({ clinic: c ? clinicOut(c) : null, plans: PLANS });
});

r.post('/', (req, res) => {
  if (myClinic(req)) throw bad('You already have a clinic profile.');
  const p = readProfile({ open_time: '10:00', close_time: '18:00', slot_minutes: 15, ...req.body });
  const id = run(`INSERT INTO clinics (owner_user_id, name, specialty, doctor_name, qualifications, registration_no, languages, insurance, address, city, lat, lng, phone, fee,
    open_time, close_time, slot_minutes, days, video_consult, about, status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'pending')`,
    req.user.id, p.name, p.specialty, p.doctor_name, p.qualifications, p.registration_no, p.languages, p.insurance, p.address, p.city, p.lat, p.lng, p.phone, p.fee,
    p.open_time, p.close_time, p.slot_minutes, p.days, p.video_consult, p.about).lastInsertRowid;
  res.status(201).json({ clinic: clinicOut(one('SELECT * FROM clinics WHERE id = ?', id)) });
});

r.patch('/me', (req, res) => {
  const c = needClinic(req);
  const cur = clinicOut(c);
  const p = readProfile(req.body, cur);
  // Changing identity fields of a verified clinic sends it back for re-verification.
  const identityChanged = c.status === 'verified' && (p.name !== c.name || p.registration_no !== c.registration_no || p.doctor_name !== c.doctor_name);
  run(`UPDATE clinics SET name=?, specialty=?, doctor_name=?, qualifications=?, registration_no=?, languages=?, insurance=?, address=?, city=?, lat=?, lng=?, phone=?, fee=?,
    open_time=?, close_time=?, slot_minutes=?, days=?, video_consult=?, about=?, status=? WHERE id=?`,
    p.name, p.specialty, p.doctor_name, p.qualifications, p.registration_no, p.languages, p.insurance, p.address, p.city, p.lat, p.lng, p.phone, p.fee,
    p.open_time, p.close_time, p.slot_minutes, p.days, p.video_consult, p.about, identityChanged ? 'pending' : c.status === 'rejected' ? 'pending' : c.status, c.id);
  res.json({ clinic: clinicOut(one('SELECT * FROM clinics WHERE id = ?', c.id)), reverify: identityChanged });
});

// Shared calendar
r.get('/bookings', (req, res) => {
  const c = needClinic(req);
  const from = String(req.query.from || todayStr());
  const to = String(req.query.to || addDays(from, 6));
  const rows = all(`SELECT b.id, b.patient_name, b.date, b.time, b.mode, b.reason, b.status, b.video_link, b.booking_fee, b.clinic_note, u.phone
    FROM bookings b JOIN users u ON u.id = b.user_id WHERE b.clinic_id = ? AND b.date BETWEEN ? AND ? ORDER BY b.date, b.time`, c.id, from, to);
  res.json({ from, to, bookings: rows.map((b) => ({ ...b, phone: '******' + b.phone.slice(-4) })) });
});

r.patch('/bookings/:id', (req, res) => {
  const c = needClinic(req);
  const b = one('SELECT * FROM bookings WHERE id = ? AND clinic_id = ?', req.params.id, c.id);
  if (!b) throw notFound();
  const { status, clinic_note } = req.body || {};
  if (status && !['confirmed', 'completed', 'no_show', 'cancelled'].includes(status)) throw bad('Invalid status.');
  run('UPDATE bookings SET status = COALESCE(?, status), clinic_note = COALESCE(?, clinic_note) WHERE id = ?', status || null, clinic_note ?? null, b.id);
  if (status === 'cancelled' && b.status === 'confirmed') {
    notifyUser(b.user_id, `ArogyaMitra: ${c.name} had to cancel your ${b.date} ${b.time} appointment. Please book another slot in the app.`).catch(() => {});
  }
  res.json({ ok: true });
});

// Patient recall / follow-up message (Basic+)
r.post('/bookings/:id/followup', async (req, res) => {
  const c = needClinic(req);
  needPlan(c, 'basic');
  const b = one('SELECT * FROM bookings WHERE id = ? AND clinic_id = ?', req.params.id, c.id);
  if (!b) throw notFound();
  const msg = String(req.body?.message || `Time for your follow-up visit at ${c.name}. Book a slot in ArogyaMitra.`).slice(0, 300);
  await notifyUser(b.user_id, `${c.name}: ${msg}`);
  res.json({ ok: true });
});

r.get('/stats', (req, res) => {
  const c = needClinic(req);
  const today = todayStr();
  const since30 = addDays(today, -30);
  const q = (sql, ...p) => one(sql, c.id, ...p).n;
  const basic = {
    today: q(`SELECT COUNT(*) n FROM bookings WHERE clinic_id=? AND date=? AND status!='cancelled'`, today),
    upcoming: q(`SELECT COUNT(*) n FROM bookings WHERE clinic_id=? AND date>=? AND status='confirmed'`, today),
    last30: q(`SELECT COUNT(*) n FROM bookings WHERE clinic_id=? AND date BETWEEN ? AND ? AND status!='cancelled'`, since30, today),
    rating: c.rating_count ? Math.round((c.rating_sum / c.rating_count) * 10) / 10 : null,
    rating_count: c.rating_count,
  };
  if (planRank[c.plan] < 1) return res.json({ plan: c.plan, basic, locked: true });
  const completed = q(`SELECT COUNT(*) n FROM bookings WHERE clinic_id=? AND date BETWEEN ? AND ? AND status='completed'`, since30, today);
  const noShow = q(`SELECT COUNT(*) n FROM bookings WHERE clinic_id=? AND date BETWEEN ? AND ? AND status='no_show'`, since30, today);
  const patients = q(`SELECT COUNT(DISTINCT patient_name) n FROM bookings WHERE clinic_id=? AND status IN ('completed','confirmed')`);
  const repeat = one(`SELECT COUNT(*) n FROM (SELECT patient_name FROM bookings WHERE clinic_id=? AND status IN ('completed','confirmed') GROUP BY patient_name HAVING COUNT(*) > 1)`, c.id).n;
  const weekly = [];
  for (let w = 7; w >= 0; w--) {
    const s = addDays(today, -7 * w - 6);
    const e = addDays(today, -7 * w);
    weekly.push({ week_start: s, bookings: q(`SELECT COUNT(*) n FROM bookings WHERE clinic_id=? AND date BETWEEN ? AND ? AND status!='cancelled'`, s, e) });
  }
  res.json({
    plan: c.plan, basic, locked: false,
    advanced: {
      kept_rate: completed + noShow ? Math.round((completed / (completed + noShow)) * 100) : null,
      no_show_rate: completed + noShow ? Math.round((noShow / (completed + noShow)) * 100) : null,
      unique_patients: patients,
      repeat_patients: repeat,
      retention_rate: patients ? Math.round((repeat / patients) * 100) : null,
      weekly,
    },
  });
});

r.get('/billing', (req, res) => {
  const c = needClinic(req);
  const month = todayStr().slice(0, 7);
  const fees = one(`SELECT COUNT(*) n, COALESCE(SUM(booking_fee),0) total FROM bookings WHERE clinic_id=? AND substr(date,1,7)=? AND status IN ('confirmed','completed')`, c.id, month);
  res.json({
    plan: c.plan, plan_until: c.plan_until, plans: PLANS, month,
    booking_fees: { count: fees.n, total_inr: fees.total, per_booking: PLANS[c.plan].booking_fee },
    payments: all('SELECT * FROM payments WHERE clinic_id = ? ORDER BY id DESC LIMIT 20', c.id),
  });
});

r.post('/plan', (req, res) => {
  const c = needClinic(req);
  const plan = req.body?.plan;
  if (!PLANS[plan]) throw bad('Unknown plan.');
  // [MOCK PAYMENT] Razorpay / UPI AutoPay would be called here in production.
  const until = plan === 'free' ? null : addDays(todayStr(), 30);
  run('UPDATE clinics SET plan = ?, plan_until = ? WHERE id = ?', plan, until, c.id);
  if (PLANS[plan].price > 0) {
    run('INSERT INTO payments (user_id, clinic_id, kind, item, amount_inr, ref) VALUES (?,?,?,?,?,?)', req.user.id, c.id, 'clinic_plan', `${PLANS[plan].label} plan (1 month)`, PLANS[plan].price, 'MOCK-' + crypto.randomBytes(4).toString('hex').toUpperCase());
  }
  res.json({ clinic: clinicOut(one('SELECT * FROM clinics WHERE id = ?', c.id)) });
});

r.get('/export.csv', (req, res) => {
  const c = needClinic(req);
  needPlan(c, 'pro');
  const rows = all('SELECT id, date, time, patient_name, mode, reason, status, booking_fee FROM bookings WHERE clinic_id = ? ORDER BY date, time', c.id);
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = ['id,date,time,patient_name,mode,reason,status,booking_fee', ...rows.map((r) => Object.values(r).map(esc).join(','))].join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="bookings-${c.id}.csv"`);
  res.send(csv);
});

export default r;
