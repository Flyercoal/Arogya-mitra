import { useState } from 'react';
import { api, todayStr, fmtTime } from '../api.js';
import { useApp } from '../store.jsx';
import { Bars, ErrorBox, Loading, Modal, RequireLogin, useApi } from '../ui.jsx';

const MEALS = ['before', 'after', 'with', 'any'];

export function ReminderForm({ initial, members, onSaved, onClose }) {
  const { t, toast } = useApp();
  const [f, setF] = useState(initial || { medicine: '', dose: '', meal: 'after', times: ['08:00'], member_id: '', start_date: todayStr(), end_date: '', notes: '' });
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = { ...f, member_id: f.member_id || null, end_date: f.end_date || null };
      if (f.id) await api(`/reminders/${f.id}`, { method: 'PATCH', body });
      else await api('/reminders', { method: 'POST', body });
      toast('✓ ' + t('save'));
      onSaved();
    } catch (err) { toast(err.message, 'err'); } finally { setBusy(false); }
  };
  return (
    <Modal title={f.id ? t('edit') : t('add_reminder')} onClose={onClose}>
      <form onSubmit={save}>
        <div className="row">
          <div className="field"><label>{t('medicine')}</label><input required value={f.medicine} onChange={(e) => setF({ ...f, medicine: e.target.value })} placeholder="e.g. Metformin" /></div>
          <div className="field"><label>{t('dose')}</label><input value={f.dose || ''} onChange={(e) => setF({ ...f, dose: e.target.value })} placeholder="e.g. 500 mg / 1 tablet" /></div>
        </div>
        <div className="field">
          <label>{t('meal')}</label>
          <div className="seg">{MEALS.map((m) => <button type="button" key={m} className={f.meal === m ? 'on' : ''} onClick={() => setF({ ...f, meal: m })}>{t(`meal_${m}`)}</button>)}</div>
        </div>
        <div className="field">
          <label>{t('times')}</label>
          <div className="row tight" style={{ gap: '.4rem' }}>
            {f.times.map((tm, i) => (
              <span key={i} className="row tight" style={{ gap: '.2rem' }}>
                <input type="time" value={tm} style={{ width: 130 }} onChange={(e) => setF({ ...f, times: f.times.map((x, j) => (j === i ? e.target.value : x)) })} required />
                {f.times.length > 1 && <button type="button" className="btn sm ghost" onClick={() => setF({ ...f, times: f.times.filter((_, j) => j !== i) })} aria-label="Remove time">✕</button>}
              </span>
            ))}
            <button type="button" className="btn sm ghost" onClick={() => setF({ ...f, times: [...f.times, '20:00'] })}>+ {t('add_time')}</button>
          </div>
        </div>
        <div className="row">
          <div className="field"><label>{t('for_whom')}</label>
            <select value={f.member_id || ''} onChange={(e) => setF({ ...f, member_id: e.target.value })}>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.relation})</option>)}
            </select>
          </div>
          <div className="field"><label>{t('start_date')}</label><input type="date" value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value })} /></div>
          <div className="field"><label>{t('end_date')}</label><input type="date" value={f.end_date || ''} onChange={(e) => setF({ ...f, end_date: e.target.value })} /></div>
        </div>
        <div className="field"><label>{t('notes')}</label><input value={f.notes || ''} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
        <p className="small muted">Enter the medicine exactly as your doctor prescribed. ArogyaMitra does not suggest medicines or doses.</p>
        <button className="btn block" disabled={busy}>{t('save')}</button>
      </form>
    </Modal>
  );
}

function Inner() {
  const { t, toast, user } = useApp();
  const today = useApi('/reminders/today');
  const all = useApi('/reminders');
  const adh = useApi('/reminders/adherence');
  const fam = useApi('/family');
  const [editing, setEditing] = useState(null);
  const reloadAll = () => { today.reload(); all.reload(); adh.reload(); };

  const log = async (d, status) => {
    try {
      await api(`/reminders/${d.reminder_id}/log`, { method: 'POST', body: { date: d.date, time: d.time, status } });
      reloadAll();
    } catch (e) { toast(e.message, 'err'); }
  };
  const toggle = async (r) => { await api(`/reminders/${r.id}`, { method: 'PATCH', body: { active: !r.active } }); reloadAll(); };
  const del = async (r) => { if (confirm(`${t('delete')} ${r.medicine}?`)) { await api(`/reminders/${r.id}`, { method: 'DELETE' }); reloadAll(); } };
  const selfId = fam.data?.members.find((m) => m.relation === 'self')?.id;

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div><div className="eyebrow">{t('nav_reminders')}</div><h1 style={{ fontSize: '2.2rem', margin: 0 }}>{t('reminders_today')}</h1></div>
        <div style={{ flex: 'initial' }}><button className="btn terra" onClick={() => setEditing({ medicine: '', dose: '', meal: 'after', times: ['08:00'], member_id: selfId || '', start_date: todayStr(), end_date: '', notes: '' })}>+ {t('add_reminder')}</button></div>
      </div>

      <div className="split section" style={{ marginTop: '1.2rem' }}>
        <div className="card">
          {today.loading ? <Loading /> : today.data?.doses.length ? today.data.doses.map((d) => (
            <div key={`${d.reminder_id}-${d.time}`} className={`dose ${d.status === 'due' ? 'due' : ''}`}>
              <div className="dose-time">{fmtTime(d.time)}</div>
              <div style={{ flex: 1 }}>
                <b>{d.medicine}</b> {d.dose && <span className="muted">· {d.dose}</span>}
                <div className="small muted">{t(`meal_${d.meal}`)}{d.member_name ? ` · ${d.member_name}` : ''}</div>
              </div>
              {d.status === 'taken' ? <span className="chip verified">✓ {t('taken')}</span>
                : d.status === 'skipped' ? <span className="chip terra">{t('skipped')}</span>
                : (
                  <div className="row tight" style={{ gap: '.3rem' }}>
                    {d.status === 'snoozed' && <span className="chip mustard">{t('snoozed')}</span>}
                    {d.status === 'due' && <span className="chip terra">{t('due_now')}</span>}
                    <button className="btn sm" onClick={() => log(d, 'taken')}>✓ {t('taken')}</button>
                    {d.status === 'due' && <button className="btn sm ghost" onClick={() => log(d, 'snoozed')}>{t('snooze')}</button>}
                    <button className="btn sm ghost" onClick={() => log(d, 'skipped')}>{t('skip')}</button>
                  </div>
                )}
            </div>
          )) : <div className="empty">{t('no_doses')}</div>}
        </div>
        <div className="stack">
          <div className="card green">
            <div className="eyebrow" style={{ color: 'var(--mustard)' }}>{t('adherence_7d')}</div>
            {adh.data && (
              <>
                <div className="stat-num">{adh.data.rate ?? '—'}%</div>
                <div className="small" style={{ marginBottom: '.8rem' }}>{adh.data.taken} / {adh.data.scheduled} doses</div>
                <div style={{ background: 'rgba(255,255,255,.08)', borderRadius: 10, padding: '.6rem' }}><Bars days={adh.data.days} /></div>
              </>
            )}
          </div>
          <div className="notice small">
            🔔 Keep this tab open for browser reminders, or use the Android app for alarms. {user?.sms_reminders ? 'SMS reminders are ON.' : 'Turn on SMS reminders in Profile for family members on basic phones.'}
          </div>
        </div>
      </div>

      <h2 className="section">{t('all_reminders')}</h2>
      <ErrorBox error={all.error} />
      <div className="grid g3">
        {all.data?.reminders.map((r) => (
          <div key={r.id} className="card" style={{ opacity: r.active ? 1 : 0.55 }}>
            <h3 style={{ marginBottom: '.2rem' }}>{r.medicine} <span className="muted small">{r.dose}</span></h3>
            <div className="small muted">{r.member_name} · {t(`meal_${r.meal}`)}</div>
            <div className="row tight" style={{ gap: '.3rem', margin: '.5rem 0' }}>{r.times.map((x) => <span className="chip" key={x}>{fmtTime(x)}</span>)}</div>
            <div className="small muted">{r.start_date}{r.end_date ? ` → ${r.end_date}` : ''}</div>
            {r.notes && <div className="small">{r.notes}</div>}
            <div className="row tight" style={{ gap: '.3rem', marginTop: '.6rem' }}>
              <button className="btn sm ghost" onClick={() => setEditing({ ...r, member_id: r.member_id || '' })}>{t('edit')}</button>
              <button className="btn sm ghost" onClick={() => toggle(r)}>{r.active ? t('pause') : t('resume')}</button>
              <button className="btn sm ghost" onClick={() => del(r)}>{t('delete')}</button>
            </div>
          </div>
        ))}
      </div>
      {editing && <ReminderForm initial={editing} members={fam.data?.members || []} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reloadAll(); }} />}
    </>
  );
}

export default function Reminders() {
  return <RequireLogin><Inner /></RequireLogin>;
}
