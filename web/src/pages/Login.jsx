import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import { UI_LANGS } from '../i18n.js';

const DEMO = [
  ['Patient (Riya, Premium)', '9000000002', 'patient123'],
  ['Caregiver (Aman)', '9000000004', 'care123'],
  ['Clinic (Sushrut Clinic)', '9000000003', 'clinic123'],
  ['Admin / Ops team', '9000000001', 'admin123'],
];

export default function Login() {
  const { t, login, lang, toast } = useApp();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [mode, setMode] = useState(params.get('mode') === 'register' ? 'register' : 'login');
  const [f, setF] = useState({ name: '', phone: '', email: '', password: '', role: params.get('role') || 'patient', referral_code: '', lang });
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [otpInfo, setOtpInfo] = useState(null); // { channel, demo_code, phone }
  const [otp, setOtp] = useState('');

  const sendOtp = async () => {
    setBusy(true);
    try {
      const r = await api('/auth/otp', { method: 'POST', body: { phone: f.phone, email: f.email } });
      setOtpInfo({ ...r, phone: f.phone, email: f.email.trim() });
      setOtp('');
    } catch (err) { toast(err.message, 'err'); } finally { setBusy(false); }
  };

  const go = (u) => {
    const next = params.get('next');
    nav(next || (u.role === 'clinic' ? '/portal' : u.role === 'admin' ? '/admin' : '/'));
  };
  const submit = async (e) => {
    e.preventDefault();
    if (mode === 'register' && !otpInfo) return sendOtp();
    setBusy(true);
    try {
      const r = mode === 'login'
        ? await api('/auth/login', { method: 'POST', body: { phone: f.phone, password: f.password } })
        : await api('/auth/register', { method: 'POST', body: { ...f, otp } });
      await login(r.token, r.user);
      go(r.user);
    } catch (err) { toast(err.message, 'err'); } finally { setBusy(false); }
  };
  const demo = async (phone, password) => {
    try { const r = await api('/auth/login', { method: 'POST', body: { phone, password } }); await login(r.token, r.user); go(r.user); } catch (e) { toast(e.message, 'err'); }
  };

  return (
    <div className="grid g2" style={{ maxWidth: 940, margin: '1rem auto' }}>
      <form className="card" onSubmit={submit}>
        <div className="tabs">
          <button type="button" className={mode === 'login' ? 'on' : ''} onClick={() => setMode('login')}>{t('login')}</button>
          <button type="button" className={mode === 'register' ? 'on' : ''} onClick={() => setMode('register')}>{t('register')}</button>
        </div>
        {mode === 'register' && (
          <>
            <div className="field">
              <div className="seg">
                <button type="button" className={f.role === 'patient' ? 'on' : ''} onClick={() => setF({ ...f, role: 'patient' })}>👪 {t('i_am_patient')}</button>
                <button type="button" className={f.role === 'clinic' ? 'on' : ''} onClick={() => setF({ ...f, role: 'clinic' })}>🏥 {t('i_am_clinic')}</button>
              </div>
            </div>
            <div className="field"><label>{t('your_name')}</label><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          </>
        )}
        <div className="field"><label>{t('phone')}</label><input required inputMode="numeric" maxLength={14} value={f.phone} readOnly={mode === 'register' && !!otpInfo} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="10-digit mobile" /></div>
        {mode === 'register' && (
          <div className="field"><label>{t('your_email')}</label><input required type="email" autoComplete="email" value={f.email} readOnly={!!otpInfo} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="name@gmail.com" /></div>
        )}
        <div className="field"><label>{t('password')}</label><input required type="password" minLength={6} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></div>
        {mode === 'register' && (
          <>
            <div className="row">
              <div className="field"><label>{t('language')}</label>
                <select value={f.lang} onChange={(e) => setF({ ...f, lang: e.target.value })}>{UI_LANGS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}</select>
              </div>
              {f.role === 'patient' && <div className="field"><label>{t('referral_optional')}</label><input value={f.referral_code} onChange={(e) => setF({ ...f, referral_code: e.target.value.toUpperCase() })} /></div>}
            </div>
            <label className="check" style={{ marginBottom: '1rem' }}><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} required /> I agree to the privacy policy. {t('privacy_note')}</label>
            {otpInfo && (
              <div className="field">
                <p className="small" style={{ margin: '0 0 .4rem' }}>
                  {otpInfo.channel === 'email'
                    ? <>{t('otp_sent')} <b>{otpInfo.email}</b>. {t('otp_check_spam')}</>
                    : <>{t('demo_otp')} <b style={{ letterSpacing: 2 }}>{otpInfo.demo_code}</b></>}
                </p>
                <label>{t('otp_code')}</label>
                <input required autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="\d{6}"
                  value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} />
                <div className="row" style={{ gap: '1rem', marginTop: '.4rem' }}>
                  <button type="button" className="link small" disabled={busy} onClick={sendOtp}>{t('resend_otp')}</button>
                  <button type="button" className="link small" onClick={() => { setOtpInfo(null); setOtp(''); }}>{t('change_number')}</button>
                </div>
              </div>
            )}
          </>
        )}
        <button className="btn block" disabled={busy || (mode === 'register' && !agree)}>
          {mode === 'login' ? t('login') : otpInfo ? t('verify_register') : t('send_otp')}
        </button>
      </form>

      <div className="card green">
        <div className="eyebrow" style={{ color: 'var(--mustard)' }}>{t('demo_accounts')}</div>
        <h3>One-click demo logins</h3>
        <p className="small" style={{ opacity: 0.85 }}>Seeded on the local server for the pilot demo.</p>
        <div className="stack">
          {DEMO.map(([label, phone, pw]) => (
            <button key={phone} className="btn ghost block" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.35)', justifyContent: 'space-between' }} onClick={() => demo(phone, pw)}>
              <span>{label}</span><span className="small" style={{ opacity: 0.7 }}>{phone} / {pw}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
