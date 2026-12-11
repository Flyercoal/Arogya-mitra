import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, download, setToken } from '../api.js';
import { useApp } from '../store.jsx';
import { RequireLogin, useApi } from '../ui.jsx';
import { UI_LANGS } from '../i18n.js';

function Inner() {
  const { t, user, setUser, toast, setLang, toggleLarge, largeText } = useApp();
  const nav = useNavigate();
  const me = useApi('/me');
  const [name, setName] = useState(user.name);
  const [nps, setNps] = useState(null);
  const [npsDone, setNpsDone] = useState(false);

  const patch = async (body) => {
    try { const r = await api('/me', { method: 'PATCH', body }); setUser(r.user); toast('✓ ' + t('save')); } catch (e) { toast(e.message, 'err'); }
  };
  const del = async () => {
    if (!confirm(t('delete_confirm'))) return;
    try { await api('/me', { method: 'DELETE' }); setToken(null); setUser(null); nav('/'); toast(t('thanks')); } catch (e) { toast(e.message, 'err'); }
  };
  const sendNps = async () => {
    try { await api('/nps', { method: 'POST', body: { score: nps } }); setNpsDone(true); } catch (e) { toast(e.message, 'err'); }
  };

  return (
    <>
      <div className="eyebrow">{t('nav_profile')}</div>
      <h1 style={{ fontSize: '2.2rem' }}>{user.name}</h1>
      <div className="grid g2">
        <div className="card">
          <h3>{t('settings')}</h3>
          <div className="field"><label>{t('name')}</label>
            <div className="row"><input value={name} onChange={(e) => setName(e.target.value)} /><button className="btn sm" style={{ flex: 'initial' }} onClick={() => patch({ name })}>{t('save')}</button></div>
          </div>
          <div className="field"><label>{t('phone')}</label><input value={user.phone} disabled /></div>
          <div className="field"><label>{t('language')}</label>
            <select value={user.lang} onChange={async (e) => { await setLang(e.target.value); patch({ lang: e.target.value }); }}>
              {UI_LANGS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
            </select>
          </div>
          <label className="check"><input type="checkbox" checked={largeText} onChange={toggleLarge} /> {t('large_text')}</label>
          {user.role === 'patient' && <>
            <label className="check"><input type="checkbox" checked={user.sms_reminders} onChange={(e) => patch({ sms_reminders: e.target.checked })} /> {t('sms_reminders')}</label>
            <label className="check"><input type="checkbox" checked={user.whatsapp_opt_in} onChange={(e) => patch({ whatsapp_opt_in: e.target.checked })} /> {t('whatsapp_updates')}</label>
            <label className="check"><input type="checkbox" checked={user.ai_consent} onChange={(e) => patch({ ai_consent: e.target.checked })} /> {t('ai_consent_setting')}</label>
          </>}
          <div style={{ marginTop: '1rem' }}><Link to="/notifications">📨 {t('notifications')} →</Link></div>
        </div>

        <div className="stack">
          {user.role === 'patient' && (
            <div className="card green">
              <div className="eyebrow" style={{ color: 'var(--mustard)' }}>Referral beats</div>
              <h3>{t('referral_code')}: <span style={{ letterSpacing: '.12em' }}>{user.referral_code}</span></h3>
              <p className="small" style={{ margin: 0 }}>{t('referral_desc')} {me.data ? `· ${me.data.referrals} joined so far.` : ''}</p>
              <button className="btn sm ghost" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.4)', marginTop: '.7rem' }}
                onClick={() => { navigator.clipboard?.writeText(`Join me on ArogyaMitra — use my code ${user.referral_code} for 30 days of free Premium.`); toast('Copied'); }}>Copy invite</button>
            </div>
          )}
          <div className="card">
            <h3>{t('nps_q')}</h3>
            {npsDone ? <p>{t('thanks')}</p> : (
              <>
                <div className="row tight" style={{ gap: '.25rem' }}>
                  {Array.from({ length: 11 }, (_, i) => (
                    <button key={i} className={`btn sm ${nps === i ? 'terra' : 'ghost'}`} style={{ minWidth: 36 }} onClick={() => setNps(i)}>{i}</button>
                  ))}
                </div>
                <button className="btn sm" style={{ marginTop: '.7rem' }} disabled={nps == null} onClick={sendNps}>{t('submit')}</button>
              </>
            )}
          </div>
          <div className="card">
            <h3>Privacy (DPDP Act, 2023)</h3>
            <p className="small muted">{t('privacy_note')}</p>
            <div className="row tight" style={{ gap: '.5rem' }}>
              <button className="btn sm ghost" onClick={() => download('/me/export', 'arogyamitra-my-data.json')}>⬇ {t('export_data')}</button>
              <button className="btn sm terra" onClick={del}>{t('delete_account')}</button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

export default function Profile() {
  return <RequireLogin><Inner /></RequireLogin>;
}
