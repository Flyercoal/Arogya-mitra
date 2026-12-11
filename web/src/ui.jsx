import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from './api.js';
import { useApp } from './store.jsx';
import { SPOKEN_LANG_NAMES } from './i18n.js';

/** Load data from the API; returns {data, error, loading, reload, setData}. */
export function useApi(path, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: !!path });
  const load = useCallback(async () => {
    if (!path) return;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await api(path);
      setState({ data, error: null, loading: false });
    } catch (error) {
      setState({ data: null, error, loading: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, ...deps]);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load, setData: (d) => setState((s) => ({ ...s, data: typeof d === 'function' ? d(s.data) : d })) };
}

export function Loading() {
  const { t } = useApp();
  return <div className="empty"><span className="spinner" /> <div className="small">{t('loading')}</div></div>;
}

export function ErrorBox({ error, onRetry }) {
  const { t } = useApp();
  if (!error) return null;
  return (
    <div className="notice terra">
      {error.message} {onRetry && <button className="btn sm ghost" onClick={onRetry}>{t('retry')}</button>}
    </div>
  );
}

export function Modal({ title, onClose, children }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: '0.6rem' }}>
          <h3 style={{ margin: 0, flex: 'initial' }}>{title}</h3>
          <button className="btn sm ghost" style={{ flex: 'initial' }} onClick={onClose} aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

const SWATCH = ['#C8553D', '#C9A24A', '#5E7F6E', '#0E4A3F'];
export const swatch = (id) => SWATCH[id % SWATCH.length];

export function ClinicCard({ c, compact }) {
  const { t, specLabel } = useApp();
  return (
    <div className="card clinic">
      <div className="clinic-swatch" style={{ background: swatch(c.id) }} aria-hidden>{c.name[0]}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="row tight" style={{ gap: '0.4rem' }}>
          <h3><Link to={`/clinic/${c.id}`}>{c.name}</Link></h3>
          {c.verified && <span className="chip verified">✓ {t('verified')}</span>}
        </div>
        <div className="meta">
          <span>{specLabel(c.specialty)}</span>
          {c.distance_km != null && <span>{c.distance_km} {t('km_away')}</span>}
          <span>{t('fee')}: {c.fee ? `₹${c.fee}` : t('free')}</span>
          {c.rating && <span>★ {c.rating} ({c.rating_count})</span>}
        </div>
        {!compact && (
          <div className="row tight" style={{ gap: '0.3rem' }}>
            {c.languages.map((l) => <span key={l} className="chip">{SPOKEN_LANG_NAMES[l] || l}</span>)}
            {c.video_consult && <span className="chip mustard">🎥 {t('video_only')}</span>}
          </div>
        )}
        <div className="small muted" style={{ marginTop: '0.3rem' }}>{c.doctor_name} · {c.address}</div>
      </div>
      <Link className="btn sm terra" to={`/clinic/${c.id}`}>{t('book')}</Link>
    </div>
  );
}

export function StatusChip({ status }) {
  const { t } = useApp();
  const cls = { confirmed: 'verified', completed: '', cancelled: 'terra', no_show: 'terra' }[status] ?? '';
  return <span className={`chip ${cls}`}>{t(`status_${status}`)}</span>;
}

export function Bars({ days }) {
  const max = Math.max(1, ...days.map((d) => d.scheduled));
  return (
    <div>
      <div className="bars" role="img" aria-label="Doses taken per day">
        {days.map((d) => (
          <div className="bar" key={d.date} title={`${d.date}: ${d.taken}/${d.scheduled}`} style={{ height: `${(d.scheduled / max) * 100}%` }}>
            <span style={{ height: d.scheduled ? `${(d.taken / d.scheduled) * 100}%` : 0 }} />
          </div>
        ))}
      </div>
      <div className="bars-labels">
        {days.map((d) => <span key={d.date}>{new Date(d.date + 'T00:00').toLocaleDateString('en-IN', { weekday: 'narrow' })}</span>)}
      </div>
    </div>
  );
}

export function RequireLogin({ children, role }) {
  const { user, ready, t } = useApp();
  if (!ready) return <Loading />;
  if (!user) return (
    <div className="card lock" style={{ maxWidth: 480, margin: '2rem auto' }}>
      <h2>{t('login')}</h2>
      <p className="muted">{t('privacy_note')}</p>
      <Link className="btn" to={`/login?next=${encodeURIComponent(window.location.pathname)}`}>{t('nav_login')}</Link>
    </div>
  );
  if (role && user.role !== role) return <div className="notice terra">This page is for {role} accounts.</div>;
  return children;
}

export function PulseLine() {
  return (
    <svg className="pulse" viewBox="0 0 500 90" preserveAspectRatio="none" aria-hidden>
      <polyline fill="none" stroke="#C8553D" strokeWidth="2.5" strokeLinejoin="round"
        points="0,45 70,45 95,15 115,75 135,5 160,80 185,45 240,45 262,12 290,70 310,45 350,45 375,25 395,58 420,45 500,45" />
      <circle cx="310" cy="45" r="5" fill="#C8553D" />
      <circle cx="310" cy="45" r="11" fill="none" stroke="#C8553D" opacity=".35" />
    </svg>
  );
}
