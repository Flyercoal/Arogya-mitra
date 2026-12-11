import { useState } from 'react';
import { api, todayStr, addDays, fmtTime } from '../api.js';
import { useApp } from '../store.jsx';
import { Loading, RequireLogin, useApi } from '../ui.jsx';

function Calendar() {
  const { t } = useApp();
  const [from, setFrom] = useState(todayStr());
  const { data, loading } = useApi(`/calendar?from=${from}&to=${addDays(from, 13)}`, [from]);
  return (
    <div className="card">
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: '.8rem' }}>
        <h3 style={{ margin: 0 }}>{t('calendar')}</h3>
        <div className="row tight" style={{ gap: '.3rem', flex: 'initial' }}>
          <button className="btn sm ghost" onClick={() => setFrom(addDays(from, -7))}>←</button>
          <button className="btn sm ghost" onClick={() => setFrom(todayStr())}>Today</button>
          <button className="btn sm ghost" onClick={() => setFrom(addDays(from, 7))}>→</button>
        </div>
      </div>
      {loading ? <Loading /> : (
        <div className="cal">
          {data?.days.map((d) => (
            <div key={d.date} className={`cal-day ${d.date === todayStr() ? 'today' : ''}`}>
              <b>{new Date(d.date + 'T00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' })}</b>
              {d.bookings.map((b) => <div key={b.id} className="cal-item b">🩺 {fmtTime(b.time)} {b.patient_name.split(' ')[0]} · {b.clinic_name}</div>)}
              {d.records.map((r) => <div key={r.id} className="cal-item r">📄 {r.title}</div>)}
              {d.doses.length > 0 && <div className="cal-item d">💊 {d.doses.length} doses · {d.doses.filter((x) => x.status === 'taken').length} ✓</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Records() {
  const { t, toast } = useApp();
  const { data, reload } = useApi('/records');
  const fam = useApi('/family');
  const [f, setF] = useState({ title: '', kind: 'lab', date: todayStr(), notes: '', member_id: '' });
  const add = async (e) => {
    e.preventDefault();
    try { await api('/records', { method: 'POST', body: { ...f, member_id: f.member_id || null } }); setF({ ...f, title: '', notes: '' }); reload(); } catch (err) { toast(err.message, 'err'); }
  };
  const del = async (id) => { await api(`/records/${id}`, { method: 'DELETE' }); reload(); };
  return (
    <div className="card">
      <h3>{t('records')}</h3>
      <form onSubmit={add}>
        <div className="row">
          <input required placeholder={t('title')} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} aria-label="Type">
            {['lab', 'prescription', 'vaccination', 'discharge', 'note'].map((k) => <option key={k}>{k}</option>)}
          </select>
          <select value={f.member_id} onChange={(e) => setF({ ...f, member_id: e.target.value })} aria-label={t('for_whom')}>
            <option value="">—</option>
            {fam.data?.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        </div>
        <div className="row" style={{ marginTop: '.5rem' }}>
          <input placeholder={t('notes')} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
          <button className="btn" style={{ flex: 'initial' }}>+ {t('add_record')}</button>
        </div>
      </form>
      <table className="tbl" style={{ marginTop: '1rem' }}>
        <thead><tr><th>{t('date')}</th><th>{t('title')}</th><th>{t('for_whom')}</th><th>{t('notes')}</th><th /></tr></thead>
        <tbody>
          {data?.records.map((r) => (
            <tr key={r.id}><td>{r.date}</td><td><span className="chip">{r.kind}</span> {r.title}</td><td>{r.member_name || '—'}</td><td className="small">{r.notes}</td>
              <td><button className="btn sm ghost" onClick={() => del(r.id)}>✕</button></td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Inner() {
  const { t, user, setUser, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const buy = async () => {
    if (!confirm('Demo checkout: ₹149 will be recorded as a MOCK payment (no real money). Continue?')) return;
    setBusy(true);
    try { const { user } = await api('/premium/subscribe', { method: 'POST' }); setUser(user); toast('✓ ' + t('premium')); } catch (e) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return (
    <>
      <div className="eyebrow">{t('nav_premium')} · Stream 03</div>
      <h1 style={{ fontSize: '2.2rem' }}>{t('premium')}</h1>
      <div className="card green" style={{ marginBottom: '1.2rem' }}>
        <div className="row">
          <div style={{ flex: 3 }}>
            <p style={{ margin: 0, fontSize: '1.1rem' }}>{t('premium_desc')}</p>
            <p className="small" style={{ opacity: 0.8, marginBottom: 0 }}>The core patient app — discovery, booking, reminders and health info — stays free forever.</p>
          </div>
          <div style={{ flex: 'initial' }}>
            {user.premium ? <span className="chip verified" style={{ fontSize: '.9rem' }}>✓ {t('premium_active')} {user.premium_until}</span>
              : <button className="btn terra" disabled={busy} onClick={buy}>{t('buy_premium')}</button>}
          </div>
        </div>
      </div>
      {user.premium ? <div className="stack"><Calendar /><Records /></div> : (
        <div className="lock">
          <h3>🔒 {t('records')} · {t('calendar')}</h3>
          <p className="muted">{t('referral_desc')}</p>
          <p>{t('referral_code')}: <b style={{ fontSize: '1.3rem', letterSpacing: '.1em' }}>{user.referral_code}</b></p>
        </div>
      )}
    </>
  );
}

export default function Premium() {
  return <RequireLogin><Inner /></RequireLogin>;
}
