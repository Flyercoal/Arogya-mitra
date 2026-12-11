// /api/consult — AI Doctor consultation (talking 3D doctor, voice in/out, optional face check).
import express, { Router } from 'express';
import { all, run } from '../db.js';
import { requireAuth, bad, HttpError } from '../auth.js';
import { clinicOut } from './public.js';
import {
  DOCTORS, ALLOWED_VOICES, CONSULT_DISCLAIMER, consultStatus, consultTurn, faceCheck, transcribe, synthesize, simliToken,
} from '../consult.js';

const r = Router();

// Simple per-user limit so one account cannot use up the free AI quota.
const WINDOW_MS = 10 * 60_000;
const LIMIT = 120;
const hits = new Map();
function limit(req, _res, next) {
  const now = Date.now();
  const h = hits.get(req.user.id) || { start: now, n: 0 };
  if (now - h.start > WINDOW_MS) { h.start = now; h.n = 0; }
  h.n++;
  hits.set(req.user.id, h);
  if (h.n > LIMIT) throw new HttpError(429, 'Too many requests. Please wait a few minutes.');
  next();
}

function needConsent(req) {
  if (req.user.ai_consent) return;
  if (req.body?.consent === true || req.query.consent === 'true') {
    run('UPDATE users SET ai_consent = 1 WHERE id = ?', req.user.id);
    run('INSERT INTO consents (user_id, kind, granted) VALUES (?,?,1)', req.user.id, 'ai_consult');
    req.user.ai_consent = 1;
    return;
  }
  throw Object.assign(new HttpError(412, 'The AI doctor needs your consent first.'), { need_consent: true });
}

const langOf = (v) => (v === 'hi' ? 'hi' : 'en');

r.get('/config', (_req, res) => {
  res.json({
    ...consultStatus(),
    doctors: Object.fromEntries(Object.entries(DOCTORS).map(([id, d]) => [id, { name: d.name, avatar: d.avatar, voices: d.voices, poster: d.poster }])),
    disclaimer: CONSULT_DISCLAIMER,
    emergency_number: '112',
  });
});

r.post('/simli-token', requireAuth, limit, async (req, res) => {
  if (consultStatus().face !== 'simli') throw new HttpError(404, 'Photo-real face is not set up.');
  try {
    res.json({ session_token: await simliToken(String(req.body?.doctor || 'priya')) });
  } catch (e) {
    console.warn('[consult] simli failed:', e.message);
    throw new HttpError(502, 'Photo-real doctor is busy. Using the 3D doctor.');
  }
});

r.post('/tts', requireAuth, limit, async (req, res) => {
  const text = String(req.body?.text || '').trim();
  const voice = String(req.body?.voice || '');
  if (!text) throw bad('Nothing to say.');
  if (text.length > 600) throw bad('Text too long.');
  if (!ALLOWED_VOICES.has(voice)) throw bad('Unknown voice.');
  try {
    res.json(await synthesize(text, voice));
  } catch (e) {
    console.warn('[consult] voice failed:', e.message);
    throw new HttpError(502, 'Voice service is busy. The text is shown on screen.');
  }
});

r.post('/transcribe', requireAuth, limit,
  express.raw({ type: ['audio/*', 'video/webm', 'application/octet-stream'], limit: '8mb' }),
  async (req, res) => {
    needConsent(req);
    if (!consultStatus().ai) throw new HttpError(503, 'Voice input is not set up on this server. Please type instead.');
    if (!Buffer.isBuffer(req.body) || req.body.length < 1000) throw bad('No speech was recorded. Please try again.');
    try {
      const text = await transcribe(req.body, String(req.headers['content-type'] || 'audio/webm'), langOf(req.query.lang));
      res.json({ text });
    } catch (e) {
      console.warn('[consult] transcribe failed:', e.message);
      throw new HttpError(502, 'Could not understand the recording. Please try again or type.');
    }
  });

r.post('/face', requireAuth, limit, async (req, res) => {
  needConsent(req);
  if (!consultStatus().ai) throw new HttpError(503, 'Face check is not set up on this server.');
  const image = String(req.body?.image || '');
  if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image)) throw bad('Please take a photo first.');
  if (image.length > 1_400_000) throw bad('Photo is too large.');
  try {
    // The photo is only sent to the AI for this answer; it is never saved.
    res.json({ ...(await faceCheck(image, langOf(req.body?.lang))), disclaimer: CONSULT_DISCLAIMER[langOf(req.body?.lang)] });
  } catch (e) {
    console.warn('[consult] face check failed:', e.message);
    throw new HttpError(502, 'Could not check the photo right now. You can continue without it.');
  }
});

r.post('/chat', requireAuth, limit, async (req, res) => {
  needConsent(req);
  const lang = langOf(req.body?.lang);
  const history = (Array.isArray(req.body?.history) ? req.body.history : [])
    .filter((m) => m && (m.role === 'patient' || m.role === 'doctor') && typeof m.text === 'string' && m.text.trim())
    .slice(-20)
    .map((m) => ({ role: m.role, text: m.text.trim().slice(0, 1000) }));
  if (!history.length || history.at(-1).role !== 'patient') throw bad('Please tell the doctor how you feel.');

  const turn = await consultTurn(history, lang, req.body?.face || null);
  if (turn.stage === 'advice') {
    // Usage stats only: a database hiccup must never block the patient's advice.
    try {
      run('INSERT INTO ai_queries (user_id, engine, specialty, urgency) VALUES (?,?,?,?)', req.user.id, `consult-${turn.engine}`, turn.specialty, turn.urgency);
    } catch (e) { console.warn('[consult] could not log query:', e.message); }
  }

  let clinics = [];
  if (turn.stage === 'advice' && turn.specialty && turn.urgency !== 'emergency') {
    const lat = parseFloat(req.body?.lat);
    const lng = parseFloat(req.body?.lng);
    const from = Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
    const pick = (spec) => all(`SELECT * FROM clinics WHERE status='verified' AND specialty = ?`, spec).map((c) => clinicOut(c, from));
    clinics = pick(turn.specialty);
    if (clinics.length < 2 && turn.specialty !== 'general') clinics = clinics.concat(pick('general'));
    if (from) clinics.sort((a, b) => a.distance_km - b.distance_km);
    clinics = clinics.slice(0, 3);
  }
  res.json({ ...turn, clinics, emergency_number: '112', disclaimer: CONSULT_DISCLAIMER[lang] });
});

export default r;
