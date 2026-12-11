import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import { ClinicCard } from '../ui.jsx';

export default function AiHelper() {
  const { t, lang, user, location, toast, refreshUser, specLabel } = useApp();
  const [consent, setConsent] = useState(!!user?.ai_consent);
  const [agreed, setAgreed] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(null);
  const hasConsent = consent || !!user?.ai_consent;

  const go = async (e) => {
    e.preventDefault();
    setBusy(true);
    setRes(null);
    try {
      const loc = location || { lat: 26.8467, lng: 80.9462 };
      const r = await api('/ai/route', { method: 'POST', body: { symptoms: text, lang, consent: true, lat: loc.lat, lng: loc.lng } });
      setRes(r);
      if (user && !user.ai_consent) refreshUser();
    } catch (err) {
      if (err.data?.need_consent) setConsent(false);
      toast(err.message, 'err');
    } finally { setBusy(false); }
  };

  return (
    <div style={{ maxWidth: 860, margin: '0 auto' }}>
      <div className="eyebrow">{t('nav_ai')} · Feature 06 · Optional</div>
      <h1 style={{ fontSize: '2.3rem' }}>{t('ai_title')}</h1>
      <p className="muted" style={{ fontSize: '1.1rem' }}>{t('ai_intro')}</p>

      {!hasConsent ? (
        <div className="card" style={{ marginTop: '1rem' }}>
          <h3>Before you start</h3>
          <ul className="muted">
            <li>This helper suggests <b>which kind of doctor</b> to see. It does not diagnose or prescribe.</li>
            <li>Emergencies are detected first and always routed to <b>112</b>.</li>
            <li>Every answer ends with a human booking link and a written disclaimer.</li>
          </ul>
          <label className="check"><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /> {t('ai_consent_text')}</label>
          <button className="btn terra" style={{ marginTop: '1rem' }} disabled={!agreed} onClick={() => setConsent(true)}>{t('ai_agree')}</button>
        </div>
      ) : (
        <form className="card" onSubmit={go} style={{ marginTop: '1rem' }}>
          <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('ai_describe')} maxLength={1000} required aria-label={t('ai_describe')} />
          <div className="row" style={{ marginTop: '.7rem', justifyContent: 'space-between' }}>
            <span className="small muted" style={{ flex: 2 }}>{t('privacy_note')}</span>
            <button className="btn terra" disabled={busy || text.trim().length < 3} style={{ flex: 'initial' }}>{busy ? <span className="spinner" /> : t('ai_route')}</button>
          </div>
        </form>
      )}

      {res && res.urgency === 'emergency' && (
        <div className="card terra section" role="alert">
          <h2>🚨 {t('ai_emergency')}</h2>
          <a className="btn" style={{ background: '#fff', color: 'var(--terra)', fontSize: '1.2rem' }} href="tel:112">📞 {t('call_112')}</a>
          <p className="small" style={{ marginBottom: 0 }}>{res.disclaimer}</p>
        </div>
      )}

      {res && res.urgency !== 'emergency' && (
        <div className="section stack">
          <div className="card green">
            <div className="eyebrow" style={{ color: 'var(--mustard)' }}>{t('ai_suggested')}</div>
            <h2 style={{ fontSize: '2rem' }}>{specLabel(res.specialty)}</h2>
            <p>{res.explanation}</p>
            <p className="small" style={{ opacity: 0.85 }}>{res.urgency === 'soon' ? '⏱ ' + t('urgency_soon') : t('urgency_routine')}</p>
            {res.alternatives?.length > 0 && <p className="small">{t('ai_also')}: {res.alternatives.map(specLabel).join(', ')}</p>}
            <div className="small" style={{ opacity: 0.7 }}>{res.engine === 'claude' ? '✨ ' + t('ai_engine_claude') : '⚙️ ' + t('ai_engine_rules')}</div>
          </div>
          {res.clinics.map((c) => <ClinicCard key={c.id} c={c} compact />)}
          <Link className="btn ghost" to={`/find?specialty=${res.specialty}`}>{t('see_clinics')} →</Link>
          {res.articles?.length > 0 && (
            <div className="card">
              <h3>{t('related_reading')}</h3>
              {res.articles.map((a) => <div key={a.slug}><Link to={`/health/${a.slug}`}>{a.title}</Link></div>)}
            </div>
          )}
          <div className="notice"><b>⚠️ {res.disclaimer}</b> {t('emergency_banner')}</div>
        </div>
      )}
    </div>
  );
}
