import crypto from 'node:crypto';
import { one, run } from './db.js';

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(pw, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const test = crypto.scryptSync(pw, salt, 64);
  const ref = Buffer.from(hash, 'hex');
  return ref.length === test.length && crypto.timingSafeEqual(ref, test);
}

export function newToken() {
  return crypto.randomBytes(32).toString('hex');
}

export function createSession(userId) {
  const token = newToken();
  run('INSERT INTO sessions (token, user_id) VALUES (?, ?)', token, userId);
  return token;
}

export function makeReferralCode(name) {
  const base = (name || 'AM').replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase() || 'AM';
  return base + crypto.randomBytes(2).toString('hex').toUpperCase();
}

/** Attaches req.user if a valid Bearer token is present. Never rejects. */
export function loadUser(req, _res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (token) {
    const u = one(
      `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`,
      token
    );
    if (u) {
      req.user = u;
      req.token = token;
    }
  }
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please log in first.' });
  next();
}

export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Please log in first.' });
  if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'Not allowed for your account type.' });
  next();
};

export function publicUser(u) {
  if (!u) return null;
  const { password_hash, ...rest } = u;
  const premium = !!(u.premium_until && u.premium_until >= new Date().toISOString().slice(0, 10));
  return { ...rest, large_text: !!u.large_text, sms_reminders: !!u.sms_reminders, whatsapp_opt_in: !!u.whatsapp_opt_in, ai_consent: !!u.ai_consent, premium };
}

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export const bad = (msg) => new HttpError(400, msg);
export const notFound = (msg = 'Not found') => new HttpError(404, msg);
