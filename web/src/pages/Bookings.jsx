import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, todayStr, fmtTime } from '../api.js';
import { useApp } from '../store.jsx';
import { ErrorBox, Loading, Modal, RequireLogin, StatusChip, useApi } from '../ui.jsx';

function BookingRow({ b, onChange }) {
  const { t, specLabel, toast } = useApp();
  const [rating, setRating] = useState(null);
  const cancel = async () => {
    if (!confirm(t('cancel_booking') + '?')) return;
    try { await api(`/bookings/${b.id}/cancel`, { method: 'POST' }); toast(t('status_cancelled')); onChange(); } catch (e) { toast(e.message, 'err'); }
  };
  const rate = async () => {
    try { await api(`/bookings/${b.id}/rate`, { method: 'POST', body: rating }); toast(t('thanks')); setRating(null); onChange(); } catch (e) { toast(e.message, 'err'); }
  };
  return (
    <div className="card">
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div style={{ flex: 3 }}>
          <div className="row tight" style={{ gap: '.4rem' }}>
            <StatusChip status={b.status} />
            {b.mode === 'video' && <span className="chip mustard">🎥 {t('video_consult')}</span>}
            <span className="muted small">#{b.id}</span>
          </div>
          <h3 style={{ margin: '.4rem 0 .1rem' }}><Link to={`/clinic/${b.clinic_id}`} style={{ textDecoration: 'none' }}>{b.clinic_name}</Link></h3>
          <div className="muted small">{specLabel(b.specialty)} · {b.clinic_address}</div>
          <div style={{ marginTop: '.4rem' }}><b>{new Date(b.date + 'T00:00').toDateString()} · {fmtTime(b.time)}</b> — {b.patient_name}{b.reason ? ` · ${b.reason}` : ''}</div>
        </div>
        <div className="row tight" style={{ flex: 2, justifyContent: 'flex-end', gap: '.4rem' }}>
          {b.status === 'confirmed' && b.video_link && <a className="btn sm" href={b.video_link} target="_blank" rel="noreferrer">🎥 {t('join_video')}</a>}
          {b.status === 'confirmed' && b.mode !== 'video' && <a className="btn sm ghost" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${b.lat},${b.lng}`}>🧭 {t('directions')}</a>}
          {b.status === 'confirmed' && <button className="btn sm ghost" onClick={cancel}>{t('cancel')}</button>}
          {b.status === 'completed' && !b.rated && <button className="btn sm terra" onClick={() => setRating({ stars: 5, comment: '' })}>★ {t('rate_visit')}</button>}
          {b.status === 'completed' && <Link className="btn sm ghost" to={`/clinic/${b.clinic_id}`}>{t('book')} again</Link>}
        </div>
      </div>
      {rating && (
        <Modal title={t('rate_visit')} onClose={() => setRating(null)}>
          <div style={{ fontSize: '2rem', marginBottom: '.6rem' }}>
            {[1, 2, 3, 4, 5].map((s) => (
              <button key={s} onClick={() => setRating({ ...rating, stars: s })} style={{ background: 'none', border: 0, cursor: 'pointer', color: s <= rating.stars ? 'var(--mustard)' : 'var(--line)', fontSize: '2rem' }} aria-label={`${s} stars`}>★</button>
            ))}
          </div>
          <textarea rows={3} placeholder="Optional comment" value={rating.comment} onChange={(e) => setRating({ ...rating, comment: e.target.value })} />
          <button className="btn block" style={{ marginTop: '.8rem' }} onClick={rate}>{t('submit')}</button>
        </Modal>
      )}
    </div>
  );
}

export default function Bookings() {
  const { t } = useApp();
  return (
    <RequireLogin>
      <Inner t={t} />
    </RequireLogin>
  );
}

function Inner({ t }) {
  const { data, error, loading, reload } = useApi('/bookings');
  const [tab, setTab] = useState('upcoming');
  if (loading) return <Loading />;
  const today = todayStr();
  const list = (data?.bookings || []).filter((b) => (tab === 'upcoming' ? b.status === 'confirmed' && b.date >= today : !(b.status === 'confirmed' && b.date >= today)));
  if (tab === 'upcoming') list.reverse();
  return (
    <>
      <div className="eyebrow">{t('nav_bookings')}</div>
      <h1 style={{ fontSize: '2.2rem' }}>{t('nav_bookings')}</h1>
      <div className="tabs">
        <button className={tab === 'upcoming' ? 'on' : ''} onClick={() => setTab('upcoming')}>{t('upcoming')}</button>
        <button className={tab === 'past' ? 'on' : ''} onClick={() => setTab('past')}>{t('past')}</button>
      </div>
      <ErrorBox error={error} onRetry={reload} />
      <div className="stack">
        {list.length ? list.map((b) => <BookingRow key={b.id} b={b} onChange={reload} />) : (
          <div className="empty">{t('no_bookings')} <Link to="/find">{t('nav_find')} →</Link></div>
        )}
      </div>
    </>
  );
}
