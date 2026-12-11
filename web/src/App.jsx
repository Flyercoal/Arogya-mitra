import { useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from './store.jsx';
import { UI_LANGS } from './i18n.js';
import ReminderWatcher from './ReminderWatcher.jsx';
import { api } from './api.js';
import Home from './pages/Home.jsx';
import Find from './pages/Find.jsx';
import ClinicDetail from './pages/ClinicDetail.jsx';
import Bookings from './pages/Bookings.jsx';
import Reminders from './pages/Reminders.jsx';
import Vitals from './pages/Vitals.jsx';
import Health, { Article } from './pages/Health.jsx';
import AiHelper from './pages/AiHelper.jsx';
import Consult from './pages/Consult.jsx';
import Family from './pages/Family.jsx';
import Premium from './pages/Premium.jsx';
import Profile from './pages/Profile.jsx';
import Notifications from './pages/Notifications.jsx';
import Login from './pages/Login.jsx';
import ClinicPortal from './pages/ClinicPortal.jsx';
import Admin from './pages/Admin.jsx';

function Header() {
  const { user, t, lang, setLang, largeText, toggleLarge, logout } = useApp();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const nav = useNavigate();
  useEffect(() => { setOpen(false); }, [loc.pathname]);

  const links = !user || user.role === 'patient'
    ? [['/find', 'nav_find'], ['/consult', 'nav_consult'], ['/ai', 'nav_ai'], ['/health', 'nav_health'], ...(user ? [['/bookings', 'nav_bookings'], ['/reminders', 'nav_reminders'], ['/vitals', 'nav_vitals'], ['/family', 'nav_family'], ['/premium', 'nav_premium']] : [])]
    : user.role === 'clinic' ? [['/portal', 'nav_clinic_portal'], ['/health', 'nav_health']]
    : [['/admin', 'nav_admin'], ['/find', 'nav_find'], ['/health', 'nav_health']];

  return (
    <>
      <div className="emergency" role="note">
        <span>{t('emergency_banner')}</span>
        <a href="tel:112">📞 {t('call_112')}</a>
      </div>
      <header className="top">
        <div className="top-inner">
          <Link to="/" className="brand"><span className="brand-dot" />Arogya<b>Mitra</b></Link>
          <button className="btn sm ghost menu-btn" onClick={() => setOpen(!open)} aria-label="Menu">☰</button>
          <nav className={`main ${open ? 'open' : ''}`}>
            {links.map(([to, k]) => <NavLink key={to} to={to}>{t(k)}</NavLink>)}
          </nav>
          <div className="top-tools">
            <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label={t('language')} style={{ width: 'auto', padding: '0.35rem 0.5rem' }}>
              {UI_LANGS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
            </select>
            <button className="btn sm ghost" onClick={toggleLarge} title={t('large_text')} aria-pressed={largeText}>A<span style={{ fontSize: '1.2em' }}>A</span></button>
            {user ? (
              <>
                <NavLink to="/profile" className="btn sm ghost" title={t('nav_profile')}>👤 {user.name.replace(/^Dr\.? /, '').split(' ')[0]}</NavLink>
                <button className="btn sm ghost" onClick={async () => { await logout(); nav('/'); }}>{t('nav_logout')}</button>
              </>
            ) : (
              <Link className="btn sm" to="/login">{t('nav_login')}</Link>
            )}
          </div>
        </div>
      </header>
    </>
  );
}

export default function App() {
  const { toasts, t } = useApp();
  const loc = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
  const [integ, setInteg] = useState(null);
  useEffect(() => { api('/health').then((h) => setInteg(h.integrations)).catch(() => {}); }, []);
  return (
    <>
      <Header />
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/find" element={<Find />} />
          <Route path="/clinic/:id" element={<ClinicDetail />} />
          <Route path="/bookings" element={<Bookings />} />
          <Route path="/reminders" element={<Reminders />} />
          <Route path="/vitals" element={<Vitals />} />
          <Route path="/health" element={<Health />} />
          <Route path="/health/:slug" element={<Article />} />
          <Route path="/ai" element={<AiHelper />} />
          <Route path="/consult" element={<Consult />} />
          <Route path="/family" element={<Family />} />
          <Route path="/premium" element={<Premium />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/login" element={<Login />} />
          <Route path="/portal/*" element={<ClinicPortal />} />
          <Route path="/admin/*" element={<Admin />} />
          <Route path="*" element={<div className="empty"><h2>Page not found</h2><Link to="/">Home</Link></div>} />
        </Routes>
      </main>
      <footer className="foot">
        <div><b>ArogyaMitra AI</b> — “{t('tagline')}”</div>
        <div style={{ marginTop: '.4rem' }}>{t('privacy_note')} {t('not_advice')}</div>
        {integ && (
          <div style={{ marginTop: '.4rem', fontSize: '.8rem', opacity: 0.8 }}>
            APIs in use — Local ArogyaMitra API ✓ · AI: {integ.ai.engine === 'claude' ? `Claude API (${integ.ai.model}) [external]` : 'offline rule engine [local]'} · SMS/WhatsApp: {integ.sms === 'twilio' ? 'Twilio [external]' : 'local outbox'} · Video: Jitsi Meet [external, free] · Maps: OpenStreetMap [external, free] · Payments: mock
          </div>
        )}
        <div style={{ marginTop: '.4rem' }}>B.Tech 7th Semester · Entrepreneurial Activity · SunderDeep Engineering College · AKTU</div>
      </footer>
      <ReminderWatcher />
      <div className="toasts" aria-live="polite">
        {toasts.map((x) => <div key={x.id} className={`toast ${x.kind === 'err' ? 'err' : ''}`}>{x.msg}</div>)}
      </div>
    </>
  );
}
