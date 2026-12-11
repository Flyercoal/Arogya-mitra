// End-to-end smoke test: boots the API on a throwaway database and exercises
// every major flow. Run with `npm test`.
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'am-'));
process.env.DB_PATH = path.join(tmp, 'test.db');
process.env.PORT = '4999';
process.env.AI_ENABLED = 'false';
// Never touch the real (cloud) database from tests.
delete process.env.TURSO_DATABASE_URL;
delete process.env.TURSO_AUTH_TOKEN;
// ...and never send real SMS (uses the on-screen demo OTP instead).
for (const k of Object.keys(process.env)) if (k.startsWith('TWILIO_') || k === 'BREVO_API_KEY' || k === 'GROQ_API_KEY' || k === 'SIMLI_API_KEY') delete process.env[k];
await import('../src/index.js');
await new Promise((r) => setTimeout(r, 400));

const B = 'http://localhost:4999/api';
async function api(method, url, body, token) {
  const res = await fetch(B + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}
const ok = (name) => console.log('  ✓', name);

const h = await api('GET', '/health');
assert.equal(h.status, 200); ok('health');

const meta = await api('GET', '/meta');
assert.ok(meta.data.specialties.includes('dental')); ok('meta');

const near = await api('GET', '/clinics?lat=26.85&lng=80.95&q=tooth pain');
assert.ok(near.data.clinics.length >= 1 && near.data.clinics.every((c) => c.verified));
assert.equal(near.data.clinics[0].specialty, 'dental'); ok('symptom search → dental, verified only');

const all = await api('GET', '/clinics');
assert.ok(!all.data.clinics.some((c) => c.name === 'New Life Clinic')); ok('pending clinics hidden');

const hi = await api('GET', '/clinics?language=bn');
assert.ok(hi.data.clinics.every((c) => c.languages.includes('bn'))); ok('language filter');

// sign-up OTP
const regBody = { name: 'Test User', phone: '9876543210', email: 'Test.User@example.com', password: 'secret1', referral_code: (await api('POST', '/auth/login', { phone: '9000000002', password: 'patient123' })).data.user.referral_code };
assert.equal((await api('POST', '/auth/register', regBody)).status, 400); ok('register needs OTP');
assert.equal((await api('POST', '/auth/otp', { phone: '9876543210', email: 'not-an-email' })).status, 400); ok('OTP needs a valid email');
const otp1 = await api('POST', '/auth/otp', { phone: '9876543210', email: 'Test.User@example.com' });
assert.equal(otp1.status, 200);
assert.equal(otp1.data.channel, 'demo');
assert.match(otp1.data.demo_code, /^\d{6}$/); ok('OTP issued (demo code without email service)');
assert.equal((await api('POST', '/auth/otp', { phone: '9876543210', email: 'test.user@example.com' })).status, 429); ok('OTP resend cool-down');
assert.equal((await api('POST', '/auth/otp', { phone: '9000000002', email: 'x@example.com' })).status, 400); ok('OTP refused for registered number');
const wrong = String((Number(otp1.data.demo_code) + 1) % 1_000_000).padStart(6, '0');
const bad1 = await api('POST', '/auth/register', { ...regBody, otp: wrong });
assert.equal(bad1.status, 400);
assert.match(bad1.data.error, /Wrong OTP/); ok('wrong OTP rejected');
const notesOtp = await api('POST', '/auth/login', { phone: '9000000001', password: 'admin123' });
const outbox = await api('GET', '/admin/notifications', null, notesOtp.data.token);
assert.ok(!outbox.data.notifications.some((n) => n.body.includes(otp1.data.demo_code)), 'OTP must not be stored in the outbox'); ok('OTP code not stored in outbox');
const reg = await api('POST', '/auth/register', { ...regBody, otp: otp1.data.demo_code });
assert.equal(reg.status, 201);
assert.equal(reg.data.user.email ?? (await api('GET', '/me', null, reg.data.token)).data.user.email, 'test.user@example.com');
assert.equal((await api('POST', '/auth/register', { ...regBody, phone: '9876543211', otp: otp1.data.demo_code })).status, 400); ok('register with OTP; email saved; OTP single use');
assert.equal((await api('POST', '/auth/otp', { phone: '9876543212', email: 'TEST.user@example.com' })).status, 400); ok('email already used is refused');
assert.ok(reg.data.user.premium, 'referral grants premium trial'); ok('register with referral → premium trial');
const T = reg.data.token;

// find an open slot (try next 7 days at clinic 1)
let date, time;
for (let i = 1; i < 8 && !time; i++) {
  const d = new Date(); d.setDate(d.getDate() + i);
  date = d.toISOString().slice(0, 10);
  const s = await api('GET', `/clinics/1/slots?date=${date}`);
  time = s.data.slots?.find((x) => x.available)?.time;
}
const bk = await api('POST', '/bookings', { clinic_id: 1, date, time, reason: 'test', mode: 'video' }, T);
assert.equal(bk.status, 201, JSON.stringify(bk.data));
assert.ok(bk.data.booking.video_link.startsWith('https://meet.jit.si/')); ok('book video slot');

const again = await api('POST', '/bookings', { clinic_id: 1, date, time }, T);
assert.equal(again.status, 409); ok('double-booking blocked (slot lock)');

const notes = await api('GET', '/notifications', null, T);
assert.ok(notes.data.notifications.some((n) => n.channel === 'sms')); ok('SMS confirmation in outbox');

const rem = await api('POST', '/reminders', { medicine: 'Paracetamol', dose: '1 tab', meal: 'after', times: ['00:00', '23:59'] }, T);
assert.equal(rem.status, 201);
const log = await api('POST', `/reminders/${rem.data.reminder.id}/log`, { time: '00:00', status: 'taken' }, T);
assert.equal(log.status, 200);
const today = await api('GET', '/reminders/today', null, T);
assert.equal(today.data.doses.find((d) => d.time === '00:00').status, 'taken'); ok('reminder + dose log');
const snooze = await api('POST', `/reminders/${rem.data.reminder.id}/log`, { time: '23:59', status: 'snoozed' }, T);
assert.ok(snooze.data.snooze_until); ok('snooze');

const adh = await api('GET', '/reminders/adherence', null, T);
assert.ok(adh.data.days.length === 7); ok('adherence');

const noConsent = await api('POST', '/ai/route', { symptoms: 'itchy rash on arm' }, T);
assert.equal(noConsent.status, 412); ok('AI requires consent');
const ai = await api('POST', '/ai/route', { symptoms: 'itchy rash on arm', consent: true, lat: 26.85, lng: 80.95 }, T);
assert.equal(ai.data.specialty, 'dermatology');
assert.ok(ai.data.disclaimer && ai.data.clinics.length); ok('AI routing (rules) → dermatology + disclaimer + clinics');
const em = await api('POST', '/ai/route', { symptoms: 'severe chest pain and sweating' }, T);
assert.equal(em.data.urgency, 'emergency'); ok('emergency red flag → 112');
const kid = await api('POST', '/ai/route', { symptoms: 'my child has cough and fever' }, T);
assert.equal(kid.data.specialty, 'pediatrics'); ok('child symptoms → paediatrician first');
const hiAi = await api('POST', '/ai/route', { symptoms: 'दांत में दर्द', lang: 'hi' }, T);
assert.equal(hiAi.data.specialty, 'dental'); ok('Hindi symptom routing');

const art = await api('GET', '/articles/when-to-call-112?lang=ta');
assert.equal(art.data.article.lang, 'ta'); ok('multilingual article');

const rec = await api('POST', '/records', { title: 'BP log', notes: '120/80' }, T);
assert.equal(rec.status, 201); ok('premium records');
const cal = await api('GET', '/calendar', null, T);
assert.equal(cal.data.days.length, 14); ok('family calendar');

// vitals
const v1 = await api('POST', '/vitals', { kind: 'bp', value1: 124, value2: 78 }, T);
assert.equal(v1.status, 201, JSON.stringify(v1.data));
assert.equal(v1.data.reading.level, 'normal');
assert.equal(v1.data.reading.display, '124/78 mmHg');
const vBad = await api('POST', '/vitals', { kind: 'bp', value1: 80, value2: 120 }, T);
assert.equal(vBad.status, 400);
const vFuture = await api('POST', '/vitals', { kind: 'weight', value1: 60, measured_at: '2999-01-01 08:00' }, T);
assert.equal(vFuture.status, 400); ok('vitals: log BP + validation');
const vSugar = await api('POST', '/vitals', { kind: 'sugar', value1: 132, context: 'fasting' }, T);
assert.equal(vSugar.data.reading.level, 'high');
const vOx = await api('POST', '/vitals', { kind: 'spo2', value1: 89 }, T);
assert.equal(vOx.data.reading.level, 'urgent'); ok('vitals: sugar / SpO2 classification');
const vl = await api('GET', '/vitals', null, T);
assert.equal(vl.data.readings.length, 3);
assert.equal(vl.data.latest.bp.id, v1.data.reading.id);
assert.ok(vl.data.ranges.bp); ok('vitals: list + latest per kind');
const vDel = await api('DELETE', `/vitals/${vOx.data.reading.id}`, null, T);
assert.equal(vDel.status, 200);
const riya = await api('POST', '/auth/login', { phone: '9000000002', password: 'patient123' });
assert.equal((await api('DELETE', `/vitals/${v1.data.reading.id}`, null, riya.data.token)).status, 404); ok('vitals: delete, owner only');
const demoV = await api('GET', '/vitals', null, riya.data.token);
assert.ok(demoV.data.readings.length > 0, 'demo vitals seeded'); ok('vitals: demo data seeded');

// caregiver
const cg = await api('POST', '/caregivers', { phone: '9000000004' }, T);
assert.equal(cg.status, 201);
const cgLogin = await api('POST', '/auth/login', { phone: '9000000004', password: 'care123' });
const me = await api('GET', '/me', null, T);
const ov = await api('GET', `/caregivers/${me.data.user.id}/overview`, null, cgLogin.data.token);
assert.equal(ov.status, 200);
assert.ok(ov.data.vitals.some((v) => v.kind === 'sugar')); ok('caregiver shared view (incl. latest vitals)');
await api('POST', '/vitals', { kind: 'bp', value1: 165, value2: 100 }, T);
const cgNotes = await api('GET', '/notifications', null, cgLogin.data.token);
assert.ok(cgNotes.data.notifications.some((n) => n.body.includes('165/100'))); ok('vitals: caregiver alerted on high reading');

// clinic portal
const cl = await api('POST', '/auth/login', { phone: '9000000003', password: 'clinic123' });
const CT = cl.data.token;
const cb = await api('GET', `/clinic/bookings?from=${date}&to=${date}`, null, CT);
assert.ok(cb.data.bookings.some((b) => b.id === bk.data.booking.id)); ok('clinic shared calendar');
const st = await api('GET', '/clinic/stats', null, CT);
assert.equal(st.data.locked, false); ok('clinic analytics (basic plan)');
const fu = await api('POST', `/clinic/bookings/${bk.data.booking.id}/followup`, { message: 'Please come for review' }, CT);
assert.equal(fu.status, 200); ok('patient recall message');
const done = await api('PATCH', `/clinic/bookings/${bk.data.booking.id}`, { status: 'completed' }, CT);
assert.equal(done.status, 200);
const rate = await api('POST', `/bookings/${bk.data.booking.id}/rate`, { stars: 5 }, T);
assert.equal(rate.status, 200); ok('complete visit + rating');
const csv = await fetch(B + '/clinic/export.csv', { headers: { Authorization: `Bearer ${CT}` } });
assert.equal(csv.status, 402); ok('CSV export gated to Pro');
const up = await api('POST', '/clinic/plan', { plan: 'pro' }, CT);
assert.equal(up.data.clinic.plan, 'pro'); ok('upgrade plan (mock payment)');

// new clinic signup → admin verify
const ncOtp = await api('POST', '/auth/otp', { phone: '9123456780', email: 'drnew@example.com' });
const nc = await api('POST', '/auth/register', { name: 'Dr New', phone: '9123456780', email: 'drnew@example.com', password: 'secret1', role: 'clinic', otp: ncOtp.data.demo_code });
const ncp = await api('POST', '/clinic', { name: 'Test Clinic', specialty: 'ent', lat: 26.86, lng: 80.94, open_time: '09:00', close_time: '13:00', slot_minutes: 15 }, nc.data.token);
assert.equal(ncp.data.clinic.status, 'pending');
const ad = await api('POST', '/auth/login', { phone: '9000000001', password: 'admin123' });
const q = await api('GET', '/admin/clinics?status=pending', null, ad.data.token);
assert.ok(q.data.clinics.some((c) => c.id === ncp.data.clinic.id));
await api('POST', `/admin/clinics/${ncp.data.clinic.id}/verify`, { status: 'verified' }, ad.data.token);
const vis = await api('GET', `/clinics/${ncp.data.clinic.id}`);
assert.equal(vis.status, 200); ok('clinic signup → admin verify → visible');
const ast = await api('GET', '/admin/stats', null, ad.data.token);
assert.ok(ast.data.appointments_kept_rate !== undefined); ok('admin impact stats');

const forbidden = await api('GET', '/admin/stats', null, T);
assert.equal(forbidden.status, 403); ok('role checks');

// AI Doctor (no Groq key in tests → rule-based fallback, no network)
const cc = await api('GET', '/consult/config');
assert.equal(cc.status, 200);
assert.ok(cc.data.doctors.priya && cc.data.doctors.arjun && cc.data.ai === false); ok('consult config');
assert.equal((await api('POST', '/consult/chat', { history: [{ role: 'patient', text: 'fever' }] })).status, 401); ok('consult needs login');
const cr = await api('POST', '/consult/chat', { history: [{ role: 'patient', text: 'I have tooth pain since two days' }], lang: 'en', consent: true, lat: 26.85, lng: 80.95 }, T);
assert.equal(cr.status, 200);
assert.equal(cr.data.stage, 'advice'); assert.equal(cr.data.specialty, 'dental');
assert.ok(cr.data.clinics.length >= 1 && cr.data.disclaimer); ok('consult rules fallback → dental + nearby clinics');
const ce = await api('POST', '/consult/chat', { history: [{ role: 'patient', text: 'severe chest pain and cannot breathe' }], lang: 'hi', consent: true }, T);
assert.equal(ce.data.urgency, 'emergency'); assert.equal(ce.data.clinics.length, 0); ok('consult emergency → 112');
assert.equal((await api('POST', '/consult/chat', { history: [{ role: 'doctor', text: 'hi' }], consent: true }, T)).status, 400); ok('consult needs a patient message');
assert.equal((await api('POST', '/consult/tts', { text: 'hello', voice: 'en-US-Fake' }, T)).status, 400); ok('consult rejects unknown voice');
assert.equal((await api('POST', '/consult/face', { image: 'data:image/jpeg;base64,AAAA', consent: true }, T)).status, 503); ok('face check off without AI key');
assert.equal((await api('POST', '/consult/simli-token', { doctor: 'priya' }, T)).status, 404);
assert.equal(cc.data.face, '3d'); ok('photo-real face off without Simli key → 3D doctor');

const exp = await api('GET', '/me/export', null, T);
assert.ok(exp.data.bookings.length >= 1);
const del = await api('DELETE', '/me', null, T);
assert.equal(del.status, 200);
const gone = await api('GET', '/me', null, T);
assert.equal(gone.status, 401); ok('data export + account deletion');

console.log('\nAll smoke tests passed.');
process.exit(0);
