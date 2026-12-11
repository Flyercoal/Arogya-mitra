import { Router } from 'express';
import { one, all, run, todayStr, nowHM, addDays, DB_KIND } from '../db.js';
import { SPECIALTIES, LANGUAGES, INSURANCE, matchSpecialties, haversineKm, isEmergency } from '../symptoms.js';
import { routeSymptoms, DISCLAIMER, aiStatus } from '../ai.js';
import { bad, notFound } from '../auth.js';
import { twilioEnabled } from '../notify.js';
import { emailEnabled } from '../email.js';
import { consultStatus } from '../consult.js';

const r = Router();

export const PLANS = {
  free: { price: 0, booking_fee: 25, label: 'Free', features: ['Verified profile & badge', 'Shared booking calendar', 'SMS/WhatsApp booking confirmations to patients'] },
  basic: { price: 999, booking_fee: 15, label: 'Basic', features: ['Everything in Free', 'Analytics: no-show & retention', 'Patient follow-up / recall messages', 'Lower booking fee (₹15)'] },
  pro: { price: 2499, booking_fee: 10, label: 'Pro', features: ['Everything in Basic', 'Video consult links', 'CSV export of bookings', 'Lowest booking fee (₹10)'] },
};
export const PREMIUM_PRICE = 149;

export function clinicOut(c, from) {
  const out = {
    ...c,
    languages: c.languages ? c.languages.split(',').filter(Boolean) : [],
    insurance: c.insurance ? c.insurance.split(',').filter(Boolean) : [],
    days: c.days.split(',').map(Number),
    video_consult: !!c.video_consult,
    verified: c.status === 'verified',
    rating: c.rating_count ? Math.round((c.rating_sum / c.rating_count) * 10) / 10 : null,
  };
  delete out.rating_sum;
  if (from && Number.isFinite(from.lat) && Number.isFinite(from.lng)) {
    out.distance_km = Math.round(haversineKm(from.lat, from.lng, c.lat, c.lng) * 10) / 10;
  }
  return out;
}

r.get('/health', (_req, res) => {
  res.json({
    ok: true,
    time: new Date().toISOString(),
    integrations: {
      ai: aiStatus(),
      sms: twilioEnabled.sms ? 'twilio' : 'local-log',
      whatsapp: twilioEnabled.whatsapp ? 'twilio' : 'local-log',
      payments: 'mock',
      email_otp: emailEnabled ? 'brevo' : 'demo-code',
      ai_doctor: consultStatus().engine, ai_doctor_face: consultStatus().face,
      database: DB_KIND === 'turso' ? 'turso-cloud' : 'local-file',
      video: 'jitsi-meet (public links)',
    },
  });
});

r.get('/meta', (_req, res) => {
  const cities = all(`SELECT city, AVG(lat) lat, AVG(lng) lng, COUNT(*) n FROM clinics WHERE status='verified' GROUP BY city ORDER BY n DESC`);
  res.json({ specialties: SPECIALTIES, languages: LANGUAGES, insurance: INSURANCE, cities, plans: PLANS, premium_price: PREMIUM_PRICE, disclaimer: DISCLAIMER, emergency_number: '112' });
});

/**
 * Clinic discovery. Only VERIFIED clinics are ever returned to patients.
 * Ordering is by distance (or name) — never by subscription plan. No pay-to-rank.
 */
r.get('/clinics', (req, res) => {
  const { specialty, language, insurance, q, city, video } = req.query;
  const lat = parseFloat(req.query.lat);
  const lng = parseFloat(req.query.lng);
  const radius = parseFloat(req.query.radius) || 0;
  const from = Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;

  let rows = all(`SELECT * FROM clinics WHERE status = 'verified'`);
  let matchedSpecialties = [];
  if (specialty) rows = rows.filter((c) => c.specialty === specialty);
  if (language) rows = rows.filter((c) => c.languages.split(',').includes(language));
  if (insurance) rows = rows.filter((c) => c.insurance.split(',').includes(insurance));
  if (city) rows = rows.filter((c) => c.city.toLowerCase() === String(city).toLowerCase());
  if (video === '1' || video === 'true') rows = rows.filter((c) => c.video_consult);
  if (q) {
    const term = String(q).toLowerCase().trim();
    matchedSpecialties = matchSpecialties(term).map((m) => m.specialty);
    rows = rows.filter((c) =>
      c.name.toLowerCase().includes(term) ||
      (c.doctor_name || '').toLowerCase().includes(term) ||
      (c.address || '').toLowerCase().includes(term) ||
      c.specialty.includes(term) ||
      matchedSpecialties.includes(c.specialty)
    );
  }
  let out = rows.map((c) => clinicOut(c, from));
  if (from) {
    if (radius > 0) out = out.filter((c) => c.distance_km <= radius);
    out.sort((a, b) => a.distance_km - b.distance_km);
  } else {
    out.sort((a, b) => a.name.localeCompare(b.name));
  }
  res.json({ clinics: out, matched_specialties: matchedSpecialties, emergency: q ? isEmergency(q) : false });
});

r.get('/clinics/:id', (req, res) => {
  const c = one(`SELECT * FROM clinics WHERE id = ? AND status = 'verified'`, req.params.id);
  if (!c) throw notFound('Clinic not found or not yet verified.');
  const lat = parseFloat(req.query.lat);
  const lng = parseFloat(req.query.lng);
  const reviews = all(`SELECT r.stars, r.comment, r.created_at, u.name FROM ratings r JOIN users u ON u.id = r.user_id
    WHERE r.clinic_id = ? ORDER BY r.id DESC LIMIT 10`, c.id).map((x) => ({ ...x, name: x.name.split(' ')[0] }));
  res.json({ clinic: clinicOut(c, Number.isFinite(lat) ? { lat, lng } : null), reviews });
});

export function computeSlots(clinic, date) {
  const today = todayStr();
  if (date < today || date > addDays(today, 30)) return { open: false, reason: 'Bookings open up to 30 days ahead.', slots: [] };
  const dow = new Date(date + 'T00:00:00').getDay();
  if (!clinic.days.split(',').map(Number).includes(dow)) return { open: false, reason: 'Clinic is closed on this day.', slots: [] };
  const taken = new Set(all(`SELECT time FROM bookings WHERE clinic_id = ? AND date = ? AND status IN ('confirmed','completed')`, clinic.id, date).map((b) => b.time));
  const toMin = (hm) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
  const fmt = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const start = toMin(clinic.open_time);
  const end = toMin(clinic.close_time);
  const nowM = date === today ? toMin(nowHM()) + 15 : -1;
  const slots = [];
  for (let m = start; m + clinic.slot_minutes <= end; m += clinic.slot_minutes) {
    const t = fmt(m);
    slots.push({ time: t, available: !taken.has(t) && m > nowM });
  }
  return { open: true, slots };
}

r.get('/clinics/:id/slots', (req, res) => {
  const c = one(`SELECT * FROM clinics WHERE id = ? AND status = 'verified'`, req.params.id);
  if (!c) throw notFound('Clinic not found.');
  const date = String(req.query.date || todayStr());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw bad('date must be YYYY-MM-DD');
  res.json({ date, ...computeSlots(c, date) });
});

// ---- Health articles ------------------------------------------------------
function articleOut(a, lang, full = false) {
  const tr = JSON.parse(a.translations);
  const t = tr[lang] || tr.en;
  const out = {
    id: a.id, slug: a.slug, category: a.category, specialty: a.specialty, reviewed_by: a.reviewed_by,
    read_minutes: a.read_minutes, lang: tr[lang] ? lang : 'en', available_langs: Object.keys(tr),
    title: t.title, summary: t.summary,
  };
  if (full) out.body = t.body;
  return out;
}

r.get('/articles', (req, res) => {
  const lang = String(req.query.lang || 'en');
  const { category, q } = req.query;
  let rows = all('SELECT * FROM articles ORDER BY id');
  if (category) rows = rows.filter((a) => a.category === category);
  let out = rows.map((a) => articleOut(a, lang));
  if (q) {
    const term = String(q).toLowerCase();
    out = out.filter((a, i) => `${a.title} ${a.summary} ${rows[i].keywords}`.toLowerCase().includes(term));
  }
  const categories = [...new Set(all('SELECT category FROM articles').map((a) => a.category))];
  res.json({ articles: out, categories });
});

r.get('/articles/:slug', (req, res) => {
  const a = one('SELECT * FROM articles WHERE slug = ?', req.params.slug);
  if (!a) throw notFound('Article not found.');
  res.json({ article: articleOut(a, String(req.query.lang || 'en'), true) });
});

// ---- Optional AI routing ----------------------------------------------------
r.post('/ai/route', async (req, res) => {
  const { symptoms, lang = 'en', consent } = req.body || {};
  const text = String(symptoms || '').trim();
  if (text.length < 3) throw bad('Please describe what you are feeling in a few words.');
  if (text.length > 1000) throw bad('Please keep the description under 1000 characters.');
  // Explicit consent is required every time for anonymous users, and stored for logged-in users.
  const consented = req.user ? !!req.user.ai_consent || consent === true : consent === true;
  if (!consented) return res.status(412).json({ error: 'AI helper needs your consent first.', need_consent: true });
  if (req.user && consent === true && !req.user.ai_consent) {
    run('UPDATE users SET ai_consent = 1 WHERE id = ?', req.user.id);
    run('INSERT INTO consents (user_id, kind, granted) VALUES (?,?,1)', req.user.id, 'ai_routing');
  }

  const result = await routeSymptoms(text, lang);
  run('INSERT INTO ai_queries (user_id, engine, specialty, urgency) VALUES (?,?,?,?)', req.user?.id ?? null, result.engine, result.specialty, result.urgency);

  let clinics = [];
  if (result.specialty && result.urgency !== 'emergency') {
    const lat = parseFloat(req.body.lat);
    const lng = parseFloat(req.body.lng);
    const from = Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
    clinics = all(`SELECT * FROM clinics WHERE status='verified' AND specialty = ?`, result.specialty).map((c) => clinicOut(c, from));
    if (from) clinics.sort((a, b) => a.distance_km - b.distance_km);
    clinics = clinics.slice(0, 3);
  }
  res.json({
    ...result,
    clinics,
    emergency_number: '112',
    disclaimer: DISCLAIMER[lang] || DISCLAIMER.en,
  });
});

export default r;
