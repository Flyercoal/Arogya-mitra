import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../store.jsx';
import { PulseLine, useApi } from '../ui.jsx';

export default function Home() {
  const { t, user, specLabel } = useApp();
  const [q, setQ] = useState('');
  const nav = useNavigate();
  const near = useApi('/clinics?lat=26.8467&lng=80.9462');
  const preview = near.data?.clinics.slice(0, 3) || [];
  const today = useApi(user?.role === 'patient' ? '/reminders/today' : null, [user]);
  const nextDose = today.data?.doses.find((d) => d.status === 'due' || d.status === 'pending');

  return (
    <>
      <section className="hero">
        <div>
          <div className="eyebrow">{t('app_name')} · {t('tagline')}</div>
          <h1>{t('hero_title').split(',')[0]},<br /><span className="it">{t('hero_title').split(',').slice(1).join(',').trim()}</span></h1>
          <p className="muted" style={{ fontSize: '1.1rem', maxWidth: 560 }}>{t('hero_sub')}</p>
          <form className="hero-search" onSubmit={(e) => { e.preventDefault(); nav(`/find?q=${encodeURIComponent(q)}`); }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search_placeholder')} aria-label={t('search')} />
            <button className="btn terra">{t('search')}</button>
          </form>
          <div className="row tight" style={{ marginTop: '1rem', gap: '.4rem' }}>
            {['general', 'pediatrics', 'dental', 'gynecology', 'endocrinology', 'dermatology'].map((s) => (
              <Link key={s} className="chip" to={`/find?specialty=${s}`} style={{ textDecoration: 'none' }}>{specLabel(s)}</Link>
            ))}
          </div>
          <PulseLine />
        </div>
        <div className="phone" aria-hidden>
          <div className="phone-in">
            <div className="eyebrow" style={{ color: 'var(--muted)' }}>{t('near_you')} · Lucknow</div>
            <h3>Verified Clinics</h3>
            {preview.map((c, i) => (
              <div key={c.id} className="row tight" style={{ background: 'var(--cream)', borderRadius: 10, padding: '.6rem', marginBottom: '.5rem', gap: '.6rem' }}>
                <span style={{ width: 28, height: 28, borderRadius: 6, background: ['#C8553D', '#C9A24A', '#5E7F6E'][i] }} />
                <div style={{ flex: 1 }}><b style={{ fontSize: '.9rem' }}>{c.name}</b><div className="small muted">{specLabel(c.specialty)} · {c.distance_km} km</div></div>
                <Link to={`/clinic/${c.id}`} className="small" style={{ fontWeight: 600 }}>{t('book')}</Link>
              </div>
            ))}
            <div style={{ background: 'var(--terra-soft)', borderLeft: '3px solid var(--terra)', borderRadius: 8, padding: '.5rem .7rem', marginTop: '.8rem' }}>
              <div className="eyebrow" style={{ margin: 0 }}>Reminder · {nextDose ? nextDose.time : '8:30 PM'}</div>
              <div className="small">{nextDose ? `${nextDose.medicine} ${nextDose.dose || ''} — ${t(`meal_${nextDose.meal}`)}` : 'Metformin 500mg — after dinner'}</div>
            </div>
          </div>
        </div>
      </section>

      <section className="section grid g3">
        {[['01', 'step1', 'step1_d', '/find', ''], ['02', 'step2', 'step2_d', '/find', 'flat'], ['03', 'step3', 'step3_d', '/reminders', 'terra']].map(([n, k, d, to, cls], i) => (
          <Link key={n} to={to} className={`card ${i === 0 ? 'green' : cls}`} style={{ textDecoration: 'none' }}>
            <h2 style={{ marginBottom: 0 }}>Step {n}</h2>
            <div className="eyebrow" style={{ color: i === 1 ? 'var(--terra)' : 'var(--mustard)' }}>{t(k)}</div>
            <p style={{ margin: 0 }}>{t(d)}</p>
          </Link>
        ))}
      </section>

      <section className="section grid g2">
        <div className="card">
          <div className="eyebrow">{t('nav_ai')} · optional</div>
          <h2>{t('ai_title')}</h2>
          <p className="muted">{t('ai_intro')}</p>
          <Link className="btn terra" to="/ai">{t('ai_route')} →</Link>
        </div>
        <div className="card green">
          <div className="eyebrow" style={{ color: 'var(--mustard)' }}>Trust-by-design</div>
          <h2>No diagnoses. No ads. No pay-to-rank.</h2>
          <p>Every clinic is verified by our team. Listings are ordered by distance only — clinics can never pay to rank higher. Health data is never sold or used for ads.</p>
          <Link className="btn ghost" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.4)' }} to="/health">{t('health_info')} →</Link>
        </div>
      </section>

      {!user && (
        <section className="section card flat" style={{ background: 'var(--cream)' }}>
          <div className="row">
            <div style={{ flex: 2 }}>
              <h2>Run a small clinic?</h2>
              <p className="muted" style={{ margin: 0 }}>Get a free verified profile, a shared booking calendar and SMS/WhatsApp confirmations for your patients. Optional plans from ₹999/month add analytics and patient recall.</p>
            </div>
            <div style={{ flex: 'initial' }}><Link className="btn" to="/login?mode=register&role=clinic">{t('i_am_clinic')} →</Link></div>
          </div>
        </section>
      )}
    </>
  );
}
