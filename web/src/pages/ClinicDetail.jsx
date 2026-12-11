import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, todayStr, addDays, fmtTime } from '../api.js';
import { useApp } from '../store.jsx';
import { ErrorBox, Loading, Modal, swatch, useApi } from '../ui.jsx';
import { SPOKEN_LANG_NAMES } from '../i18n.js';
import ClinicMap from '../LazyMap.jsx';

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function ClinicDetail() {
  const { id } = useParams();
  const { t, user, location, specLabel, toast, lang } = useApp();
  const nav = useNavigate();
  const qs = location ? `?lat=${location.lat}&lng=${location.lng}` : '';
  const { data, error, loading } = useApi(`/clinics/${id}${qs}`);
  const [date, setDate] = useState(todayStr());
  const slots = useApi(`/clinics/${id}/slots?date=${date}`, [date]);
  const [time, setTime] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState(null);
  const family = useApi(user?.role === 'patient' ? '/family' : null, [user]);
  const [form, setForm] = useState({ member_id: '', mode: 'in_person', reason: '' });
  const [busy, setBusy] = useState(false);

  useEffect(() => { setTime(null); }, [date]);

  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  const c = data.clinic;
  const dates = Array.from({ length: 14 }, (_, i) => addDays(todayStr(), i));

  const book = async () => {
    setBusy(true);
    try {
      const { booking } = await api('/bookings', { method: 'POST', body: { clinic_id: c.id, date, time, ...form, member_id: form.member_id || undefined } });
      setConfirming(false);
      setDone(booking);
      slots.reload();
    } catch (e) {
      toast(e.message, 'err');
      if (e.status === 409) { slots.reload(); setConfirming(false); setTime(null); }
    } finally { setBusy(false); }
  };

  return (
    <>
      <Link to="/find" className="small">← {t('nav_find')}</Link>
      <div className="split" style={{ marginTop: '1rem' }}>
        <div className="stack">
          <div className="card">
            <div className="clinic">
              <div className="clinic-swatch" style={{ background: swatch(c.id), width: 60, height: 60, fontSize: '1.6rem' }}>{c.name[0]}</div>
              <div style={{ flex: 1 }}>
                <div className="eyebrow" style={{ margin: 0 }}>{specLabel(c.specialty)}</div>
                <h1 style={{ fontSize: '2rem', margin: '.1rem 0' }}>{c.name}</h1>
                <div className="row tight" style={{ gap: '.4rem' }}>
                  {c.verified && <span className="chip verified">✓ {t('verified')} by ArogyaMitra</span>}
                  {c.rating && <span className="chip">★ {c.rating} · {c.rating_count} {t('reviews')}</span>}
                  {c.distance_km != null && <span className="chip">{c.distance_km} {t('km_away')}</span>}
                </div>
              </div>
            </div>
            <table className="tbl" style={{ marginTop: '1rem' }}>
              <tbody>
                <tr><th>Doctor</th><td>{c.doctor_name} <span className="muted">({c.qualifications}) · Reg. {c.registration_no}</span></td></tr>
                <tr><th>{t('fee')}</th><td>{c.fee ? `₹${c.fee}` : t('free')} <span className="muted small">(paid at clinic)</span></td></tr>
                <tr><th>{t('hours')}</th><td>{fmtTime(c.open_time)} – {fmtTime(c.close_time)} · {c.days.map((d) => DAY[d]).join(', ')}</td></tr>
                <tr><th>{t('languages_spoken')}</th><td>{c.languages.map((l) => SPOKEN_LANG_NAMES[l]).join(', ')}</td></tr>
                <tr><th>{t('insurance')}</th><td>{c.insurance.join(', ') || '—'}</td></tr>
                <tr><th>Address</th><td>{c.address}</td></tr>
              </tbody>
            </table>
            <div className="row tight" style={{ marginTop: '.8rem', gap: '.5rem' }}>
              {c.phone && <a className="btn sm ghost" href={`tel:${c.phone}`}>📞 {t('call_clinic')}</a>}
              <a className="btn sm ghost" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}`}>🧭 {t('directions')}</a>
            </div>
            {c.about && <p className="muted" style={{ marginBottom: 0 }}>{c.about}</p>}
          </div>

          <div className="card">
            <h2>{t('book_slot')}</h2>
            <label>{t('pick_date')}</label>
            <div className="dates">
              {dates.map((d) => {
                const dt = new Date(d + 'T00:00');
                const closed = !c.days.includes(dt.getDay());
                return (
                  <button key={d} className={d === date ? 'on' : ''} onClick={() => setDate(d)} style={closed ? { opacity: 0.4 } : null}>
                    <div className="small">{dt.toLocaleDateString(lang === 'en' ? 'en-IN' : `${lang}-IN`, { weekday: 'short' })}</div>
                    <b>{dt.getDate()}</b>
                  </button>
                );
              })}
            </div>
            <label style={{ marginTop: '1rem' }}>{t('pick_slot')}</label>
            {slots.loading ? <Loading /> : !slots.data?.open ? <div className="empty">{slots.data?.reason || t('no_slots')}</div> : (
              <div className="slots">
                {slots.data.slots.map((s) => (
                  <button key={s.time} disabled={!s.available} className={time === s.time ? 'on' : ''} onClick={() => setTime(s.time)}>{fmtTime(s.time)}</button>
                ))}
              </div>
            )}
            <div style={{ marginTop: '1rem' }}>
              {user?.role === 'patient' ? (
                <button className="btn terra block" disabled={!time} onClick={() => setConfirming(true)}>{t('book')} {time ? `· ${fmtTime(time)}` : ''}</button>
              ) : !user ? (
                <button className="btn block" onClick={() => nav(`/login?next=/clinic/${c.id}`)}>{t('login_to_book')}</button>
              ) : <div className="notice">Log in with a patient account to book.</div>}
            </div>
          </div>
        </div>

        <div className="stack">
          <ClinicMap clinics={[c]} me={location?.label === 'my_location' ? location : null} height={320} />
          <div className="card">
            <h3>{t('reviews')}</h3>
            {data.reviews.length ? data.reviews.map((r, i) => (
              <div key={i} style={{ borderBottom: '1px solid var(--line)', padding: '.5rem 0' }}>
                <b>{'★'.repeat(r.stars)}</b><span className="muted">{'★'.repeat(5 - r.stars)}</span> · {r.name}
                {r.comment && <div className="small">{r.comment}</div>}
              </div>
            )) : <div className="muted small">Reviews appear after completed visits.</div>}
          </div>
        </div>
      </div>

      {confirming && (
        <Modal title={t('confirm_booking')} onClose={() => setConfirming(false)}>
          <p><b>{c.name}</b><br />{new Date(date + 'T00:00').toDateString()} · {fmtTime(time)}</p>
          <div className="field">
            <label>{t('booking_for')}</label>
            <select value={form.member_id} onChange={(e) => setForm({ ...form, member_id: e.target.value })}>
              {family.data?.members.map((m) => <option key={m.id} value={m.relation === 'self' ? '' : m.id}>{m.name} ({m.relation})</option>)}
            </select>
          </div>
          {c.video_consult && (
            <div className="field">
              <div className="seg">
                <button className={form.mode === 'in_person' ? 'on' : ''} onClick={() => setForm({ ...form, mode: 'in_person' })}>🏥 {t('in_person')}</button>
                <button className={form.mode === 'video' ? 'on' : ''} onClick={() => setForm({ ...form, mode: 'video' })}>🎥 {t('video_consult')}</button>
              </div>
            </div>
          )}
          <div className="field">
            <label>{t('reason_optional')}</label>
            <input value={form.reason} maxLength={300} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </div>
          <button className="btn terra block" disabled={busy} onClick={book}>{busy ? '…' : t('confirm_booking')}</button>
        </Modal>
      )}
      {done && (
        <Modal title={t('booking_confirmed')} onClose={() => setDone(null)}>
          <p style={{ fontSize: '1.1rem' }}>✅ <b>#{done.id}</b> · {done.patient_name}<br />{c.name}<br />{new Date(done.date + 'T00:00').toDateString()} · {fmtTime(done.time)}</p>
          <div className="notice">📱 {t('sms_whatsapp_sent')}</div>
          {done.video_link && <p><a className="btn" href={done.video_link} target="_blank" rel="noreferrer">🎥 {t('join_video')}</a></p>}
          <div className="row" style={{ marginTop: '1rem' }}>
            <Link className="btn" to="/bookings">{t('nav_bookings')}</Link>
            <Link className="btn ghost" to="/reminders">{t('add_reminder')}</Link>
          </div>
        </Modal>
      )}
    </>
  );
}
