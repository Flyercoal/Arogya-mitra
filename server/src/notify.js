// SMS / WhatsApp notifications.
//
// [EXTERNAL API — OPTIONAL] Twilio Programmable Messaging (SMS + WhatsApp).
//   Enabled only when TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_SMS_FROM
//   (and/or TWILIO_WHATSAPP_FROM) are set in server/.env.
// [LOCAL DEFAULT] Without those keys every message is written to the
//   `notifications` table ("outbox") and printed to the console, and the
//   patient sees it in the app's Notifications screen. Nothing leaves the laptop.
import { run, one } from './db.js';

const SID = process.env.TWILIO_ACCOUNT_SID;
const TOKEN = process.env.TWILIO_AUTH_TOKEN;
const SMS_FROM = process.env.TWILIO_SMS_FROM;
const WA_FROM = process.env.TWILIO_WHATSAPP_FROM;

export const twilioEnabled = { sms: !!(SID && TOKEN && SMS_FROM), whatsapp: !!(SID && TOKEN && WA_FROM) };
// SMS_OTP_ONLY=true: only sign-up OTPs use real SMS (saves free trial credit);
// booking confirmations and reminders stay in the in-app Notifications outbox.
const OTP_ONLY = process.env.SMS_OTP_ONLY === 'true';

function e164(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.startsWith('91') && digits.length === 12) return `+${digits}`;
  return digits ? `+${digits}` : null;
}

async function sendTwilio(channel, to, body) {
  const from = channel === 'whatsapp' ? `whatsapp:${WA_FROM}` : SMS_FROM;
  const dest = channel === 'whatsapp' ? `whatsapp:${to}` : to;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${SID}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${SID}:${TOKEN}`).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ To: dest, From: from, Body: body }),
  });
  if (!res.ok) throw new Error(`Twilio ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

/** Send on one channel. Always records the message in the outbox. */
export async function notify(userId, channel, body) {
  const user = userId ? one('SELECT phone FROM users WHERE id = ?', userId) : null;
  const to = e164(user?.phone);
  let status = 'logged';
  let provider = 'local-log';
  let error = null;
  if (channel !== 'in_app' && to && twilioEnabled[channel] && !OTP_ONLY) {
    provider = 'twilio';
    try {
      await sendTwilio(channel, to, body);
      status = 'sent';
    } catch (e) {
      status = 'failed';
      error = e.message;
    }
  }
  run(
    'INSERT INTO notifications (user_id, channel, to_phone, body, status, provider, error) VALUES (?,?,?,?,?,?,?)',
    userId ?? null, channel, to, body, status, provider, error
  );
  console.log(`[notify:${channel}:${status}] → ${to ?? 'n/a'} :: ${body}`);
}

// [EXTERNAL API — OPTIONAL] Twilio Verify — sends and checks sign-up OTPs with Twilio's
// own approved OTP message (also allowed on free trial accounts, which cannot send
// custom SMS text). Enabled when TWILIO_VERIFY_SID (VA...) is set with the Twilio keys.
const VERIFY_SID = process.env.TWILIO_VERIFY_SID;
export const verifyEnabled = !!(SID && TOKEN && VERIFY_SID);

async function verifyPost(pathPart, body) {
  const res = await fetch(`https://verify.twilio.com/v2/Services/${VERIFY_SID}/${pathPart}`, {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${SID}:${TOKEN}`).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(body),
  });
  return { ok: res.ok, status: res.status, data: await res.json().catch(() => ({})) };
}

/** Start an OTP by SMS through Twilio Verify. Throws with Twilio's message on failure. */
export async function verifyStart(phone) {
  const r = await verifyPost('Verifications', { To: e164(phone), Channel: 'sms' });
  run('INSERT INTO notifications (user_id, channel, to_phone, body, status, provider, error) VALUES (?,?,?,?,?,?,?)',
    null, 'sms', e164(phone), 'ArogyaMitra: sign-up OTP sent (code hidden).', r.ok ? 'sent' : 'failed', 'twilio-verify', r.ok ? null : String(r.data.message || r.status));
  if (!r.ok) throw new Error(r.data.message || `Twilio Verify ${r.status}`);
}

/** True when the code is right. Expired / unknown codes give false. */
export async function verifyCheck(phone, code) {
  const r = await verifyPost('VerificationCheck', { To: e164(phone), Code: String(code) });
  return r.ok && r.data.status === 'approved';
}

/** SMS to a number with no account yet (sign-up OTP). Returns true if really sent by SMS.
 *  The code itself is never written to the outbox, only a masked note. */
export async function smsToPhone(phone, body, logBody = body) {
  const to = e164(phone);
  let status = 'logged';
  let provider = 'local-log';
  let error = null;
  if (to && twilioEnabled.sms) {
    provider = 'twilio';
    try {
      await sendTwilio('sms', to, body);
      status = 'sent';
    } catch (e) {
      status = 'failed';
      error = e.message;
    }
  }
  run('INSERT INTO notifications (user_id, channel, to_phone, body, status, provider, error) VALUES (?,?,?,?,?,?,?)',
    null, 'sms', to, logBody, status, provider, error);
  return status === 'sent';
}

/** Booking confirmation goes out on SMS, plus WhatsApp if the user opted in. */
export async function notifyUser(userId, body, { whatsapp = true } = {}) {
  const u = one('SELECT whatsapp_opt_in FROM users WHERE id = ?', userId);
  await notify(userId, 'sms', body);
  if (whatsapp && u?.whatsapp_opt_in) await notify(userId, 'whatsapp', body);
}
