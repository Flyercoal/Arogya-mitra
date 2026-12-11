// Runs once a minute inside the API process (a pilot-scale stand-in for a queue worker).
//  1. 2-hour pre-visit reminder for every confirmed booking.
//  2. SMS medicine reminders for users who switched on "SMS reminders"
//     (for family members on basic phones). App users also get on-device notifications.
import { all, run, todayStr, nowHM } from './db.js';
import { notifyUser, notify } from './notify.js';

const sentDoseKeys = new Set();

async function tick() {
  const now = new Date();
  const today = todayStr(now);

  // 1) appointment reminders — anything starting within the next 2 hours
  const soon = all(`SELECT b.*, c.name clinic_name, c.address FROM bookings b JOIN clinics c ON c.id = b.clinic_id
    WHERE b.status = 'confirmed' AND b.reminder_sent = 0 AND b.date BETWEEN ? AND ?`, today, todayStr(new Date(now.getTime() + 2 * 3600e3)));
  for (const b of soon) {
    const at = new Date(`${b.date}T${b.time}:00`);
    const mins = (at - now) / 60000;
    if (mins > 0 && mins <= 120) {
      run('UPDATE bookings SET reminder_sent = 1 WHERE id = ?', b.id);
      await notifyUser(b.user_id, `ArogyaMitra reminder: ${b.patient_name}'s visit at ${b.clinic_name} is at ${b.time} today. ${b.mode === 'video' ? `Join: ${b.video_link}` : b.address || ''}`);
    }
  }

  // 2) SMS medicine reminders
  const hm = nowHM(now);
  const rems = all(`SELECT r.*, f.name member_name FROM reminders r JOIN users u ON u.id = r.user_id
    LEFT JOIN family_members f ON f.id = r.member_id
    WHERE u.sms_reminders = 1 AND r.active = 1 AND r.start_date <= ? AND (r.end_date IS NULL OR r.end_date >= ?)`, today, today);
  for (const r of rems) {
    for (const t of JSON.parse(r.times)) {
      const key = `${r.id}|${today}|${t}`;
      if (t === hm && !sentDoseKeys.has(key)) {
        sentDoseKeys.add(key);
        const meal = { before: 'before food', after: 'after food', with: 'with food', any: '' }[r.meal];
        await notify(r.user_id, 'sms', `ArogyaMitra: time for ${r.medicine}${r.dose ? ' ' + r.dose : ''} ${meal}${r.member_name ? ` (${r.member_name})` : ''}.`);
      }
    }
  }
  // snoozed doses that are due again
  const snoozed = all(`SELECT d.*, r.medicine, r.user_id FROM dose_logs d JOIN reminders r ON r.id = d.reminder_id JOIN users u ON u.id = r.user_id
    WHERE d.status = 'snoozed' AND d.snooze_until <= ? AND u.sms_reminders = 1`, now.toISOString());
  for (const d of snoozed) {
    run(`UPDATE dose_logs SET snooze_until = NULL WHERE id = ?`, d.id);
    await notify(d.user_id, 'sms', `ArogyaMitra: snoozed reminder — please take ${d.medicine} now.`);
  }
  if (sentDoseKeys.size > 5000) sentDoseKeys.clear();
}

export function startScheduler() {
  const run1 = () => tick().catch((e) => console.error('[scheduler]', e.message));
  setTimeout(run1, 3000);
  return setInterval(run1, 60_000);
}
