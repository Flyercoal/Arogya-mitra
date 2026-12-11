import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { ClinicCard, ErrorBox, Loading, useApi } from '../ui.jsx';
import { SPOKEN_LANG_NAMES } from '../i18n.js';
import ClinicMap from '../LazyMap.jsx';

export default function Find() {
  const { t, meta, location, setLocation, locate, toast, specLabel } = useApp();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [view, setView] = useState('list');

  const f = {
    q: params.get('q') || '', specialty: params.get('specialty') || '', language: params.get('language') || '',
    insurance: params.get('insurance') || '', video: params.get('video') || '',
  };
  const set = (k, v) => { const p = new URLSearchParams(params); v ? p.set(k, v) : p.delete(k); setParams(p, { replace: true }); };
  useEffect(() => { setQ(f.q); }, [f.q]);

  const loc = location || (meta?.cities?.[0] ? { lat: meta.cities[0].lat, lng: meta.cities[0].lng, label: meta.cities[0].city } : { lat: 26.8467, lng: 80.9462, label: 'Lucknow' });
  const qs = useMemo(() => {
    const p = new URLSearchParams({ lat: loc.lat, lng: loc.lng });
    for (const [k, v] of Object.entries(f)) if (v) p.set(k, v);
    return p.toString();
  }, [loc.lat, loc.lng, f.q, f.specialty, f.language, f.insurance, f.video]); // eslint-disable-line react-hooks/exhaustive-deps
  const { data, error, loading, reload } = useApi(`/clinics?${qs}`);

  const useGps = async () => {
    try { await locate(); toast('📍 ' + t('near_you')); } catch { toast('Location permission denied — showing city centre.', 'err'); }
  };

  return (
    <>
      <div className="eyebrow">{t('nav_find')}</div>
      <h1 style={{ fontSize: '2.2rem' }}>{t('step1_d')}</h1>

      <form className="filters" onSubmit={(e) => { e.preventDefault(); set('q', q.trim()); }}>
        <div className="row tight" style={{ gap: '.4rem', flexWrap: 'nowrap' }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search_placeholder')} aria-label={t('search')} />
          <button className="btn">{t('search')}</button>
        </div>
        <select value={f.specialty} onChange={(e) => set('specialty', e.target.value)} aria-label={t('all_specialties')}>
          <option value="">{t('all_specialties')}</option>
          {meta?.specialties.map((s) => <option key={s} value={s}>{specLabel(s)}</option>)}
        </select>
        <select value={f.language} onChange={(e) => set('language', e.target.value)} aria-label={t('any_language')}>
          <option value="">{t('any_language')}</option>
          {meta?.languages.map((l) => <option key={l} value={l}>{SPOKEN_LANG_NAMES[l] || l}</option>)}
        </select>
        <select value={f.insurance} onChange={(e) => set('insurance', e.target.value)} aria-label={t('any_insurance')}>
          <option value="">{t('any_insurance')}</option>
          {meta?.insurance.map((i) => <option key={i} value={i}>{i}</option>)}
        </select>
        <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={!!f.video} onChange={(e) => set('video', e.target.checked ? '1' : '')} /> {t('video_only')}</label>
      </form>

      <div className="row" style={{ justifyContent: 'space-between', marginBottom: '1rem' }}>
        <div className="row tight" style={{ gap: '.5rem' }}>
          <button className="btn sm ghost" onClick={useGps}>📍 {t('use_my_location')}</button>
          <select style={{ width: 'auto' }} value={location?.label === 'my_location' ? '' : loc.label}
            onChange={(e) => { const c = meta.cities.find((x) => x.city === e.target.value); if (c) setLocation({ lat: c.lat, lng: c.lng, label: c.city }); }} aria-label={t('city')}>
            {location?.label === 'my_location' && <option value="">{t('near_you')}</option>}
            {meta?.cities.map((c) => <option key={c.city} value={c.city}>{c.city}</option>)}
          </select>
          {data && <span className="muted small">{data.clinics.length} {t('results')}</span>}
        </div>
        <div className="seg" style={{ flex: 'initial' }}>
          <button className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>List</button>
          <button className={view === 'map' ? 'on' : ''} onClick={() => setView('map')}>Map</button>
        </div>
      </div>

      {data?.emergency && <div className="notice terra" style={{ marginBottom: '1rem' }}>🚨 {t('ai_emergency')} <a href="tel:112"><b>112</b></a></div>}
      {data?.matched_specialties?.length > 0 && (
        <div className="notice" style={{ marginBottom: '1rem' }}>
          Showing clinics for: {data.matched_specialties.map((s) => <b key={s}>{specLabel(s)} </b>)} · <Link to="/ai">{t('ai_title')}</Link>
        </div>
      )}
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : data && (
        <div className={view === 'map' ? '' : 'split'}>
          <div className="stack" style={{ display: view === 'map' ? 'none' : 'block' }}>
            {data.clinics.length ? data.clinics.map((c) => <ClinicCard key={c.id} c={c} />) : <div className="empty">{t('no_results')}</div>}
          </div>
          <ClinicMap clinics={data.clinics} me={location?.label === 'my_location' ? location : null} center={[loc.lat, loc.lng]} height={view === 'map' ? 600 : 460} />
        </div>
      )}
      <p className="small muted" style={{ marginTop: '1rem' }}>Only clinics verified by the ArogyaMitra team are listed. Results are sorted by distance — clinics cannot pay to rank higher.</p>
    </>
  );
}
