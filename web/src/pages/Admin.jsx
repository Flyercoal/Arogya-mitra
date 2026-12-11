import { useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import { Loading, RequireLogin, useApi } from '../ui.jsx';
import { SPOKEN_LANG_NAMES } from '../i18n.js';

function Queue() {
  const { specLabel, toast } = useApp();
  const [status, setStatus] = useState('pending');
  const { data, loading, reload } = useApi(`/admin/clinics?status=${status}`, [status]);
  const act = async (c, s) => {
    const note = s === 'rejected' ? prompt('Reason for rejection (sent to the clinic):') : null;
    if (s === 'rejected' && note === null) return;
    try { await api(`/admin/clinics/${c.id}/verify`, { method: 'POST', body: { status: s, note } }); toast(`${c.name} → ${s}`); reload(); } catch (e) { toast(e.message, 'err'); }
  };
  return (
    <div className="card">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h3 style={{ margin: 0 }}>Clinic verification queue</h3>
        <select style={{ width: 'auto', flex: 'initial' }} value={status} onChange={(e) => setStatus(e.target.value)}>
          {['pending', 'verified', 'rejected', 'all'].map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      <p className="small muted">Checklist: registration number matches the State Medical Council register · phone call to the clinic · address matches the map pin.</p>
      {loading ? <Loading /> : data?.clinics.length ? (
        <table className="tbl">
          <thead><tr><th>Clinic</th><th>Doctor / Reg.</th><th>Contact</th><th>Status</th><th /></tr></thead>
          <tbody>
            {data.clinics.map((c) => (
              <tr key={c.id}>
                <td><b>{c.name}</b><div className="small muted">{specLabel(c.specialty)} · {c.address}</div><div className="small muted">{c.languages.map((l) => SPOKEN_LANG_NAMES[l]).join(', ')}</div></td>
                <td>{c.doctor_name}<div className="small muted">{c.qualifications} · {c.registration_no || '—'}</div></td>
                <td className="small">{c.phone}<div className="muted">{c.owner_name} {c.owner_phone}</div></td>
                <td><span className={`chip ${c.status === 'verified' ? 'verified' : c.status === 'rejected' ? 'terra' : 'mustard'}`}>{c.status}</span></td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {c.status !== 'verified' && <button className="btn sm" onClick={() => act(c, 'verified')}>Verify</button>}{' '}
                  {c.status !== 'rejected' && <button className="btn sm ghost" onClick={() => act(c, 'rejected')}>Reject</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <div className="empty">Queue is empty 🎉</div>}
    </div>
  );
}

function Impact() {
  const { data } = useApi('/admin/stats');
  if (!data) return <Loading />;
  const sum = (arr) => Object.fromEntries(arr.map((x) => [x.role || x.status || x.engine, x.n]));
  const users = sum(data.users);
  const clinics = sum(data.clinics);
  const ai = sum(data.ai_queries);
  return (
    <div className="stack">
      <div className="card green">
        <div className="eyebrow" style={{ color: 'var(--mustard)' }}>Social impact we will measure</div>
        <h2>Patients helped, clinics retained.</h2>
        <div className="grid g3">
          <div className="kpi"><span>01 Appointments kept</span><span className="v">{data.appointments_kept_rate ?? '—'}%</span><span className="small">Booked visits that reached a clinic</span></div>
          <div className="kpi"><span>02 Adherence (30 days)</span><span className="v">{data.adherence_rate_30d ?? '—'}%</span><span className="small">Doses logged as taken</span></div>
          <div className="kpi"><span>03 Clinic retention</span><span className="v">{data.clinic_retention_90d ?? '—'}%</span><span className="small">Active at 90 days · {data.clinic_retention_180d ?? '—'}% at 180</span></div>
        </div>
      </div>
      <div className="grid g4">
        <div className="card kpi"><span className="small muted">Patients</span><span className="v">{users.patient || 0}</span></div>
        <div className="card kpi"><span className="small muted">Verified clinics</span><span className="v">{clinics.verified || 0}</span><span className="small muted">{clinics.pending || 0} pending · {data.paying_clinics} paying</span></div>
        <div className="card kpi"><span className="small muted">Bookings (30 days)</span><span className="v">{data.bookings_30d}</span></div>
        <div className="card kpi"><span className="small muted">NPS</span><span className="v">{data.nps ?? '—'}</span><span className="small muted">{data.nps_responses} responses</span></div>
        <div className="card kpi"><span className="small muted">Revenue (subscriptions + premium, mock)</span><span className="v">₹{data.revenue_inr.subscriptions_and_premium.toLocaleString('en-IN')}</span></div>
        <div className="card kpi"><span className="small muted">Booking fees this month</span><span className="v">₹{data.revenue_inr.booking_fees_this_month.toLocaleString('en-IN')}</span></div>
        <div className="card kpi"><span className="small muted">AI helper queries</span><span className="v">{(ai.claude || 0) + (ai.rules || 0) + (ai.emergency || 0)}</span><span className="small muted">Claude {ai.claude || 0} · rules {ai.rules || 0} · 112 {ai.emergency || 0}</span></div>
      </div>
    </div>
  );
}

function Outbox() {
  const { data, reload } = useApi('/admin/notifications');
  return (
    <div className="card">
      <div className="row" style={{ justifyContent: 'space-between' }}><h3 style={{ margin: 0 }}>SMS / WhatsApp outbox</h3><button className="btn sm ghost" style={{ flex: 'initial' }} onClick={reload}>Refresh</button></div>
      <table className="tbl" style={{ marginTop: '.6rem' }}>
        <thead><tr><th>Time</th><th>To</th><th>Channel</th><th>Provider</th><th>Message</th></tr></thead>
        <tbody>
          {data?.notifications.map((n) => (
            <tr key={n.id}><td className="small">{n.created_at}</td><td className="small">{n.name}<div className="muted">{n.to_phone}</div></td><td>{n.channel}</td>
              <td className="small">{n.provider} · {n.status}{n.error && <div className="terra">{n.error}</div>}</td><td className="small">{n.body}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Articles() {
  const { toast, meta, specLabel } = useApp();
  const [f, setF] = useState({ slug: '', category: 'everyday-health', specialty: 'general', reviewed_by: '', keywords: '', en_title: '', en_summary: '', en_body: '', hi_title: '', hi_summary: '', hi_body: '' });
  const save = async (e) => {
    e.preventDefault();
    const translations = { en: { title: f.en_title, summary: f.en_summary, body: f.en_body } };
    if (f.hi_title) translations.hi = { title: f.hi_title, summary: f.hi_summary, body: f.hi_body };
    try {
      await api('/admin/articles', { method: 'POST', body: { slug: f.slug, category: f.category, specialty: f.specialty, reviewed_by: f.reviewed_by, keywords: f.keywords, translations } });
      toast('Article published');
      setF({ ...f, slug: '', en_title: '', en_summary: '', en_body: '', hi_title: '', hi_summary: '', hi_body: '' });
    } catch (err) { toast(err.message, 'err'); }
  };
  const I = (k, l, p = {}) => <div className="field"><label>{l}</label><input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...p} /></div>;
  const T = (k, l) => <div className="field"><label>{l}</label><textarea rows={5} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>;
  return (
    <form className="card" onSubmit={save}>
      <h3>Publish a health article</h3>
      <p className="small muted">Every clinical claim must be reviewed by the medical advisory board before publishing. Separate paragraphs with a blank line.</p>
      <div className="row">{I('slug', 'Slug (url)', { required: true, pattern: '[a-z0-9-]+' })}{I('category', 'Category')}
        <div className="field"><label>Specialty</label><select value={f.specialty} onChange={(e) => setF({ ...f, specialty: e.target.value })}>{meta?.specialties.map((s) => <option key={s} value={s}>{specLabel(s)}</option>)}</select></div>
      </div>
      <div className="row">{I('reviewed_by', 'Reviewed by (doctor name)', { required: true })}{I('keywords', 'Search keywords')}</div>
      <div className="grid g2">
        <div>{I('en_title', 'English title', { required: true })}{I('en_summary', 'English summary')}{T('en_body', 'English body')}</div>
        <div>{I('hi_title', 'हिन्दी शीर्षक')}{I('hi_summary', 'हिन्दी सारांश')}{T('hi_body', 'हिन्दी लेख')}</div>
      </div>
      <button className="btn">Publish</button>
    </form>
  );
}

function Inner() {
  const [tab, setTab] = useState('queue');
  return (
    <>
      <div className="eyebrow">Admin · Operations (Team C) & Advisory (Team D)</div>
      <h1 style={{ fontSize: '2.2rem' }}>Operations console</h1>
      <div className="tabs">
        {[['queue', 'Verification'], ['impact', 'Impact & business'], ['outbox', 'Message outbox'], ['articles', 'Health content']].map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {tab === 'queue' && <Queue />}
      {tab === 'impact' && <Impact />}
      {tab === 'outbox' && <Outbox />}
      {tab === 'articles' && <Articles />}
    </>
  );
}

export default function Admin() {
  return <RequireLogin role="admin"><Inner /></RequireLogin>;
}
