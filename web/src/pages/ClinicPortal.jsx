import { useState } from 'react';
import { api, download, todayStr, addDays, fmtTime } from '../api.js';
import { useApp } from '../store.jsx';
import { ErrorBox, Loading, Modal, RequireLogin, StatusChip, useApi } from '../ui.jsx';
import { SPOKEN_LANG_NAMES } from '../i18n.js';
import ClinicMap from '../LazyMap.jsx';

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function ProfileForm({ clinic, onSaved }) {
  const { meta, specLabel, toast } = useApp();
  const [f, setF] = useState(clinic || {
    name: '', specialty: 'general', doctor_name: '', qualifications: '', registration_no: '', languages: ['en', 'hi'], insurance: [],
    address: '', city: 'Lucknow', lat: 26.8467, lng: 80.9462, phone: '', fee: 300, open_time: '10:00', close_time: '18:00', slot_minutes: 15,
    days: [1, 2, 3, 4, 5, 6], video_consult: false, about: '',
  });
  const [busy, setBusy] = useState(false);
  const toggle = (k, v) => setF({ ...f, [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] });
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = clinic ? await api('/clinic/me', { method: 'PATCH', body: f }) : await api('/clinic', { method: 'POST', body: f });
      toast(r.reverify ? 'Saved — identity changes need re-verification.' : '✓ Saved');
      onSaved();
    } catch (err) { toast(err.message, 'err'); } finally { setBusy(false); }
  };
  const I = (k, label, props = {}) => <div className="field"><label>{label}</label><input value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...props} /></div>;
  return (
    <form onSubmit={save} className="grid g2">
      <div className="card">
        <h3>Clinic details</h3>
        {I('name', 'Clinic name', { required: true })}
        <div className="field"><label>Primary specialty</label>
          <select value={f.specialty} onChange={(e) => setF({ ...f, specialty: e.target.value })}>{meta?.specialties.map((s) => <option key={s} value={s}>{specLabel(s)}</option>)}</select>
        </div>
        <div className="row">{I('doctor_name', 'Doctor name')}{I('qualifications', 'Qualifications')}</div>
        {I('registration_no', 'Medical council registration no. (used for verification)')}
        <div className="row">{I('phone', 'Clinic phone')}{I('fee', 'Consultation fee (₹)', { type: 'number', min: 0 })}</div>
        <div className="field"><label>Languages spoken</label>
          <div className="row tight" style={{ gap: '.6rem' }}>{meta?.languages.map((l) => <label key={l} className="check"><input type="checkbox" checked={f.languages.includes(l)} onChange={() => toggle('languages', l)} />{SPOKEN_LANG_NAMES[l]}</label>)}</div>
        </div>
        <div className="field"><label>Insurance accepted</label>
          <div className="row tight" style={{ gap: '.6rem' }}>{meta?.insurance.map((l) => <label key={l} className="check"><input type="checkbox" checked={f.insurance.includes(l)} onChange={() => toggle('insurance', l)} />{l}</label>)}</div>
        </div>
        <div className="field"><label>About</label><textarea rows={2} value={f.about || ''} onChange={(e) => setF({ ...f, about: e.target.value })} /></div>
      </div>
      <div className="card">
        <h3>Location & hours</h3>
        <div className="row">{I('address', 'Address / locality')}{I('city', 'City')}</div>
        <label>Click the map to set the exact clinic location</label>
        <ClinicMap height={240} pick={{ lat: f.lat, lng: f.lng }} center={[f.lat, f.lng]} onPick={(p) => setF({ ...f, ...p })} />
        <div className="small muted" style={{ margin: '.3rem 0 .8rem' }}>{f.lat}, {f.lng}</div>
        <div className="row">
          {I('open_time', 'Opens', { type: 'time' })}{I('close_time', 'Closes', { type: 'time' })}
          <div className="field"><label>Slot length</label>
            <select value={f.slot_minutes} onChange={(e) => setF({ ...f, slot_minutes: Number(e.target.value) })}>{[10, 15, 20, 30].map((m) => <option key={m} value={m}>{m} min</option>)}</select>
          </div>
        </div>
        <div className="field"><label>Open days</label>
          <div className="row tight" style={{ gap: '.6rem' }}>{DAY.map((d, i) => <label key={d} className="check"><input type="checkbox" checked={f.days.includes(i)} onChange={() => toggle('days', i)} />{d}</label>)}</div>
        </div>
        <label className="check"><input type="checkbox" checked={!!f.video_consult} onChange={(e) => setF({ ...f, video_consult: e.target.checked })} /> Offer video consults (Jitsi links are generated automatically)</label>
        <button className="btn block" style={{ marginTop: '1rem' }} disabled={busy}>{clinic ? 'Save changes' : 'Submit for verification'}</button>
      </div>
    </form>
  );
}

function Dashboard({ clinic }) {
  const { toast } = useApp();
  const [from, setFrom] = useState(todayStr());
  const bk = useApi(`/clinic/bookings?from=${from}&to=${addDays(from, 6)}`, [from]);
  const stats = useApi('/clinic/stats');
  const [follow, setFollow] = useState(null);
  const setStatus = async (b, status) => {
    try { await api(`/clinic/bookings/${b.id}`, { method: 'PATCH', body: { status } }); bk.reload(); stats.reload(); } catch (e) { toast(e.message, 'err'); }
  };
  const sendFollow = async () => {
    try { await api(`/clinic/bookings/${follow.id}/followup`, { method: 'POST', body: { message: follow.message } }); toast('Follow-up sent by SMS/WhatsApp'); setFollow(null); } catch (e) { toast(e.message, 'err'); }
  };
  const s = stats.data;
  const byDate = {};
  for (const b of bk.data?.bookings || []) (byDate[b.date] ||= []).push(b);
  return (
    <div className="stack">
      {s && (
        <div className="grid g4">
          <div className="card green kpi"><span className="small">Today</span><span className="v">{s.basic.today}</span></div>
          <div className="card kpi"><span className="small muted">Upcoming</span><span className="v">{s.basic.upcoming}</span></div>
          <div className="card kpi"><span className="small muted">Last 30 days</span><span className="v">{s.basic.last30}</span></div>
          <div className="card kpi"><span className="small muted">Rating</span><span className="v">{s.basic.rating ?? '—'}★</span><span className="small muted">{s.basic.rating_count} reviews</span></div>
        </div>
      )}
      {s && (s.locked ? (
        <div className="lock"><b>🔒 Analytics (kept-appointment rate, no-shows, retention)</b><div className="small muted">Available on the Basic plan (₹999/month). Your listing and ranking are the same on every plan.</div></div>
      ) : (
        <div className="grid g4">
          <div className="card kpi"><span className="small muted">Appointments kept</span><span className="v">{s.advanced.kept_rate ?? '—'}%</span></div>
          <div className="card kpi"><span className="small muted">No-show rate</span><span className="v">{s.advanced.no_show_rate ?? '—'}%</span></div>
          <div className="card kpi"><span className="small muted">Patient retention</span><span className="v">{s.advanced.retention_rate ?? '—'}%</span><span className="small muted">{s.advanced.repeat_patients}/{s.advanced.unique_patients} returning</span></div>
          <div className="card kpi"><span className="small muted">Weekly bookings</span>
            <div className="bars" style={{ height: 50 }}>{s.advanced.weekly.map((w) => <div key={w.week_start} className="bar" style={{ height: '100%' }}><span style={{ height: `${(w.bookings / Math.max(1, ...s.advanced.weekly.map((x) => x.bookings))) * 100}%` }} /></div>)}</div>
          </div>
        </div>
      ))}

      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: '.6rem' }}>
          <h3 style={{ margin: 0 }}>Shared booking calendar</h3>
          <div className="row tight" style={{ gap: '.3rem', flex: 'initial' }}>
            <button className="btn sm ghost" onClick={() => setFrom(addDays(from, -7))}>←</button>
            <button className="btn sm ghost" onClick={() => setFrom(todayStr())}>This week</button>
            <button className="btn sm ghost" onClick={() => setFrom(addDays(from, 7))}>→</button>
            {clinic.plan === 'pro' && <button className="btn sm ghost" onClick={() => download('/clinic/export.csv', 'bookings.csv')}>⬇ CSV</button>}
          </div>
        </div>
        {bk.loading ? <Loading /> : Object.keys(byDate).length === 0 ? <div className="empty">No bookings this week.</div> : Object.entries(byDate).map(([d, list]) => (
          <div key={d} style={{ marginBottom: '1rem' }}>
            <div className="eyebrow">{new Date(d + 'T00:00').toDateString()} {d === todayStr() && '· TODAY'}</div>
            <table className="tbl">
              <tbody>
                {list.map((b) => (
                  <tr key={b.id}>
                    <td style={{ width: 90 }}><b>{fmtTime(b.time)}</b></td>
                    <td>{b.patient_name} <span className="muted small">{b.phone}</span>{b.reason && <div className="small muted">{b.reason}</div>}</td>
                    <td>{b.mode === 'video' ? <a href={b.video_link} target="_blank" rel="noreferrer">🎥 Video</a> : '🏥'}</td>
                    <td><StatusChip status={b.status} /></td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {b.status === 'confirmed' && <>
                        <button className="btn sm" onClick={() => setStatus(b, 'completed')}>Visited</button>{' '}
                        <button className="btn sm ghost" onClick={() => setStatus(b, 'no_show')}>No-show</button>{' '}
                        <button className="btn sm ghost" onClick={() => confirm('Cancel and notify patient?') && setStatus(b, 'cancelled')}>Cancel</button>
                      </>}
                      {b.status === 'completed' && (clinic.plan !== 'free'
                        ? <button className="btn sm ghost" onClick={() => setFollow({ ...b, message: `Please book your follow-up visit at ${clinic.name}.` })}>Send follow-up</button>
                        : <span className="small muted">Follow-up: Basic plan</span>)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
      {follow && (
        <Modal title={`Follow-up for ${follow.patient_name}`} onClose={() => setFollow(null)}>
          <textarea rows={3} value={follow.message} onChange={(e) => setFollow({ ...follow, message: e.target.value })} maxLength={300} />
          <button className="btn block" style={{ marginTop: '.8rem' }} onClick={sendFollow}>Send SMS / WhatsApp</button>
        </Modal>
      )}
    </div>
  );
}

function Billing({ onChange }) {
  const { toast } = useApp();
  const { data, reload } = useApi('/clinic/billing');
  if (!data) return <Loading />;
  const choose = async (plan) => {
    if (plan !== 'free' && !confirm(`Demo checkout: ₹${data.plans[plan].price} will be recorded as a MOCK payment (no real money). Continue?`)) return;
    try { await api('/clinic/plan', { method: 'POST', body: { plan } }); toast('Plan updated'); reload(); onChange(); } catch (e) { toast(e.message, 'err'); }
  };
  return (
    <div className="stack">
      <div className="notice">Every plan gets the same listing and the same ranking (distance only). Plans add tools — never visibility.</div>
      <div className="grid g3">
        {Object.entries(data.plans).map(([k, p]) => (
          <div key={k} className={`card ${data.plan === k ? 'green' : ''}`}>
            <div className="eyebrow" style={data.plan === k ? { color: 'var(--mustard)' } : null}>{data.plan === k ? 'Current plan' : 'Plan'}</div>
            <h2>{p.label}</h2>
            <div className="stat-num" style={{ fontSize: '2rem' }}>₹{p.price.toLocaleString('en-IN')}<span className="small">/month</span></div>
            <ul className="small">{p.features.map((x) => <li key={x}>{x}</li>)}</ul>
            <div className="small">Booking fee: ₹{p.booking_fee} per confirmed booking</div>
            {data.plan !== k && <button className="btn terra block" style={{ marginTop: '.8rem' }} onClick={() => choose(k)}>Switch to {p.label}</button>}
          </div>
        ))}
      </div>
      <div className="card">
        <h3>This month ({data.month})</h3>
        <p>{data.booking_fees.count} confirmed bookings × ₹{data.booking_fees.per_booking} = <b>₹{data.booking_fees.total_inr}</b> assured-booking fees</p>
        {data.plan_until && <p className="small muted">Plan renews on {data.plan_until}</p>}
        <h3>Payments</h3>
        {data.payments.length ? (
          <table className="tbl"><tbody>{data.payments.map((p) => <tr key={p.id}><td>{p.created_at.slice(0, 10)}</td><td>{p.item}</td><td>₹{p.amount_inr}</td><td className="small muted">{p.ref} ({p.provider})</td></tr>)}</tbody></table>
        ) : <div className="muted small">No payments yet.</div>}
      </div>
    </div>
  );
}

function Inner() {
  const { data, error, loading, reload } = useApi('/clinic/me');
  const [tab, setTab] = useState('dash');
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  const c = data.clinic;
  if (!c) return (
    <>
      <div className="eyebrow">Clinic portal</div>
      <h1 style={{ fontSize: '2.2rem' }}>Create your free clinic profile</h1>
      <p className="muted">Our operations team verifies every clinic (registration number + a call) before it appears to patients. Verification is free.</p>
      <ProfileForm onSaved={reload} />
    </>
  );
  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div><div className="eyebrow">Clinic portal · {c.plan.toUpperCase()} plan</div><h1 style={{ fontSize: '2.2rem', margin: 0 }}>{c.name}</h1></div>
        <div style={{ flex: 'initial' }}>{c.status === 'verified' ? <span className="chip verified">✓ Verified — visible to patients</span> : <span className="chip terra">{c.status === 'pending' ? '⏳ Pending verification' : '✕ Rejected'}</span>}</div>
      </div>
      {c.status !== 'verified' && <div className="notice terra" style={{ margin: '1rem 0' }}>{c.status === 'pending' ? 'Your clinic is hidden from patients until the ArogyaMitra team verifies it (usually within 2 working days).' : `Verification was not approved: ${c.status_note || 'please update your details.'}`}</div>}
      <div className="tabs" style={{ marginTop: '1rem' }}>
        {[['dash', 'Calendar & analytics'], ['profile', 'Profile'], ['billing', 'Plan & billing']].map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {tab === 'dash' && <Dashboard clinic={c} />}
      {tab === 'profile' && <ProfileForm clinic={c} onSaved={reload} />}
      {tab === 'billing' && <Billing onChange={reload} />}
    </>
  );
}

export default function ClinicPortal() {
  return <RequireLogin role="clinic"><Inner /></RequireLogin>;
}
