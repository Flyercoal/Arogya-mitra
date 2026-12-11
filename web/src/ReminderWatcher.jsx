// While the website is open, checks every 30 s for medicine doses that are due and
// shows a browser notification (Web Notifications API — on-device, no external service)
// plus an in-page banner with Taken / Snooze buttons.
import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { useApp } from './store.jsx';

export default function ReminderWatcher() {
  const { user, t, toast } = useApp();
  const [due, setDue] = useState([]);
  const notified = useRef(new Set());

  useEffect(() => {
    if (!user || user.role !== 'patient') return;
    let stop = false;
    const check = async () => {
      try {
        const { doses } = await api('/reminders/today');
        if (stop) return;
        const d = doses.filter((x) => x.status === 'due');
        setDue(d);
        for (const x of d) {
          const key = `${x.reminder_id}|${x.date}|${x.time}|${x.snooze_until || ''}`;
          if (notified.current.has(key)) continue;
          notified.current.add(key);
          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification(`${t('time_for')}: ${x.medicine}`, { body: `${x.dose || ''} · ${t(`meal_${x.meal}`)}${x.member_name ? ` · ${x.member_name}` : ''}`, tag: key });
          }
        }
      } catch { /* offline — try again next tick */ }
    };
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
    check();
    const id = setInterval(check, 30_000);
    return () => { stop = true; clearInterval(id); };
  }, [user, t]);

  const log = async (x, status) => {
    try {
      await api(`/reminders/${x.reminder_id}/log`, { method: 'POST', body: { date: x.date, time: x.time, status } });
      setDue((d) => d.filter((y) => !(y.reminder_id === x.reminder_id && y.time === x.time)));
      toast(status === 'taken' ? '✓ ' + t('taken') : t(status === 'snoozed' ? 'snoozed' : 'skipped'));
    } catch (e) { toast(e.message, 'err'); }
  };

  if (!due.length) return null;
  const x = due[0];
  return (
    <div style={{ position: 'fixed', left: '1rem', bottom: '1rem', zIndex: 1800, maxWidth: 380 }} className="card terra" role="alert">
      <div className="eyebrow" style={{ color: '#fff' }}>⏰ {t('time_for')} · {x.time}</div>
      <h3 style={{ margin: '0 0 .2rem' }}>{x.medicine} {x.dose}</h3>
      <div className="small">{t(`meal_${x.meal}`)}{x.member_name ? ` · ${x.member_name}` : ''}{due.length > 1 ? ` · +${due.length - 1} more` : ''}</div>
      <div className="row tight" style={{ marginTop: '.7rem' }}>
        <button className="btn sm" onClick={() => log(x, 'taken')}>✓ {t('taken')}</button>
        <button className="btn sm ghost" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.5)' }} onClick={() => log(x, 'snoozed')}>{t('snooze')}</button>
        <button className="btn sm ghost" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.5)' }} onClick={() => log(x, 'skipped')}>{t('skip')}</button>
      </div>
    </div>
  );
}
