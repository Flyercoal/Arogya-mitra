import { Router } from 'express';
import { one, all, run, todayStr, addDays } from '../db.js';
import { requireRole, bad, notFound } from '../auth.js';
import { clinicOut } from './public.js';
import { notifyUser } from '../notify.js';

const r = Router();
r.use(requireRole('admin'));

// Team C — clinic verification queue
r.get('/clinics', (req, res) => {
  const status = req.query.status || 'pending';
  const rows = all(`SELECT c.*, u.name owner_name, u.phone owner_phone FROM clinics c LEFT JOIN users u ON u.id = c.owner_user_id
    WHERE (? = 'all' OR c.status = ?) ORDER BY c.created_at DESC`, status, status);
  res.json({ clinics: rows.map((c) => ({ ...clinicOut(c), owner_name: c.owner_name, owner_phone: c.owner_phone })) });
});

r.post('/clinics/:id/verify', async (req, res) => {
  const c = one('SELECT * FROM clinics WHERE id = ?', req.params.id);
  if (!c) throw notFound();
  const { status, note } = req.body || {};
  if (!['verified', 'rejected', 'pending'].includes(status)) throw bad('Invalid status.');
  run(`UPDATE clinics SET status = ?, status_note = ?, verified_at = CASE WHEN ? = 'verified' THEN datetime('now') ELSE verified_at END WHERE id = ?`, status, note || null, status, c.id);
  if (c.owner_user_id) {
    await notifyUser(c.owner_user_id, status === 'verified'
      ? `ArogyaMitra: ${c.name} is now VERIFIED and visible to patients.`
      : `ArogyaMitra: ${c.name} verification status: ${status}. ${note || ''}`, { whatsapp: false });
  }
  res.json({ ok: true });
});

// Social-impact metrics from the deck: appointments kept, adherence lift, clinic retention.
r.get('/stats', (_req, res) => {
  const today = todayStr();
  const n = (sql, ...p) => one(sql, ...p).n;
  const completed = n(`SELECT COUNT(*) n FROM bookings WHERE status='completed'`);
  const noShow = n(`SELECT COUNT(*) n FROM bookings WHERE status='no_show'`);
  const logs = one(`SELECT SUM(status='taken') t, COUNT(*) n FROM dose_logs WHERE date >= ?`, addDays(today, -30));
  const verified = n(`SELECT COUNT(*) n FROM clinics WHERE status='verified'`);
  const active90 = n(`SELECT COUNT(DISTINCT clinic_id) n FROM bookings WHERE date >= ?`, addDays(today, -90));
  const active180 = n(`SELECT COUNT(DISTINCT clinic_id) n FROM bookings WHERE date >= ?`, addDays(today, -180));
  const npsRows = all('SELECT score FROM nps');
  const promoters = npsRows.filter((x) => x.score >= 9).length;
  const detractors = npsRows.filter((x) => x.score <= 6).length;
  const revenue = one(`SELECT COALESCE(SUM(amount_inr),0) s FROM payments`).s;
  const fees = one(`SELECT COALESCE(SUM(booking_fee),0) s FROM bookings WHERE status IN ('confirmed','completed') AND substr(date,1,7) = ?`, today.slice(0, 7)).s;
  res.json({
    users: all(`SELECT role, COUNT(*) n FROM users GROUP BY role`),
    clinics: all(`SELECT status, COUNT(*) n FROM clinics GROUP BY status`),
    paying_clinics: n(`SELECT COUNT(*) n FROM clinics WHERE plan != 'free' AND status='verified'`),
    bookings_30d: n(`SELECT COUNT(*) n FROM bookings WHERE date >= ? AND status != 'cancelled'`, addDays(today, -30)),
    appointments_kept_rate: completed + noShow ? Math.round((completed / (completed + noShow)) * 100) : null,
    adherence_rate_30d: logs.n ? Math.round((logs.t / logs.n) * 100) : null,
    clinic_retention_90d: verified ? Math.round((active90 / verified) * 100) : null,
    clinic_retention_180d: verified ? Math.round((active180 / verified) * 100) : null,
    nps: npsRows.length ? Math.round(((promoters - detractors) / npsRows.length) * 100) : null,
    nps_responses: npsRows.length,
    ai_queries: all(`SELECT engine, COUNT(*) n FROM ai_queries GROUP BY engine`),
    revenue_inr: { subscriptions_and_premium: revenue, booking_fees_this_month: fees },
  });
});

r.get('/notifications', (_req, res) => {
  res.json({ notifications: all(`SELECT n.*, u.name FROM notifications n LEFT JOIN users u ON u.id = n.user_id ORDER BY n.id DESC LIMIT 100`) });
});

r.get('/nps', (_req, res) => {
  res.json({ responses: all('SELECT role, score, comment, created_at FROM nps ORDER BY id DESC LIMIT 100') });
});

// Health content curation (Team D reviews before publish)
r.post('/articles', (req, res) => {
  const { slug, category, specialty, reviewed_by, read_minutes = 2, keywords = '', translations } = req.body || {};
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) throw bad('Slug must be lowercase letters, numbers and dashes.');
  if (!translations?.en?.title || !translations?.en?.body) throw bad('English title and body are required.');
  if (!reviewed_by) throw bad('Every article must name its clinical reviewer.');
  if (one('SELECT id FROM articles WHERE slug = ?', slug)) throw bad('Slug already exists.');
  run('INSERT INTO articles (slug, category, specialty, reviewed_by, read_minutes, translations, keywords) VALUES (?,?,?,?,?,?,?)',
    slug, category || 'everyday-health', specialty || null, reviewed_by, Number(read_minutes) || 2, JSON.stringify(translations), keywords);
  res.status(201).json({ ok: true });
});

r.delete('/articles/:slug', (req, res) => {
  run('DELETE FROM articles WHERE slug = ?', req.params.slug);
  res.json({ ok: true });
});

export default r;
