import { useState } from 'react';
import { api, fmtTime } from '../api.js';
import { useApp } from '../store.jsx';
import { Bars, ErrorBox, Loading, Modal, RequireLogin, useApi } from '../ui.jsx';
import { LevelChip } from './Vitals.jsx';

function CaregiverView({ owner, onClose }) {
  const { t } = useApp();
  const { data, error, loading } = useApi(`/caregivers/${owner.user_id}/overview`);
  return (
    <Modal title={`${owner.name}`} onClose={onClose}>
      {loading ? <Loading /> : error ? <ErrorBox error={error} /> : (
        <div className="stack">
          <div>
            <div className="eyebrow">{t('reminders_today')}</div>
            {data.today.length ? data.today.map((d) => (
              <div key={`${d.reminder_id}${d.time}`} className="row tight" style={{ gap: '.5rem', padding: '.3rem 0' }}>
                <b style={{ width: 80 }}>{fmtTime(d.time)}</b><span style={{ flex: 1 }}>{d.medicine} {d.dose} <span className="muted small">{d.member_name}</span></span>
                <span className={`chip ${d.status === 'taken' ? 'verified' : d.status === 'due' || d.status === 'skipped' ? 'terra' : ''}`}>{t(d.status === 'due' ? 'due_now' : d.status)}</span>
              </div>
            )) : <div className="muted">{t('no_doses')}</div>}
          </div>
          <div>
            <div className="eyebrow">{t('adherence_7d')} · {data.adherence.rate ?? '—'}%</div>
            <Bars days={data.adherence.days} />
          </div>
          <div>
            <div className="eyebrow">{t('nav_vitals')} · {t('latest')}</div>
            {data.vitals?.length ? data.vitals.map((x) => (
              <div key={x.id} className="row tight" style={{ gap: '.5rem', padding: '.3rem 0' }}>
                <span style={{ flex: 1 }}>{t(`vital_${x.kind}`)} <b>{x.display}</b> <span className="muted small">{x.member_name} · {x.measured_at.slice(5, 10)}</span></span>
                <LevelChip level={x.level} />
              </div>
            )) : <div className="muted">{t('no_readings')}</div>}
          </div>
          <div>
            <div className="eyebrow">{t('upcoming')}</div>
            {data.upcoming.length ? data.upcoming.map((b) => <div key={b.id}>{b.date} {fmtTime(b.time)} — {b.patient_name} @ {b.clinic_name}</div>) : <div className="muted">{t('no_bookings')}</div>}
          </div>
        </div>
      )}
    </Modal>
  );
}

function Inner() {
  const { t, toast } = useApp();
  const fam = useApi('/family');
  const cg = useApi('/caregivers');
  const [m, setM] = useState({ name: '', relation: 'mother', age: '' });
  const [phone, setPhone] = useState('');
  const [viewing, setViewing] = useState(null);

  const addMember = async (e) => {
    e.preventDefault();
    try { await api('/family', { method: 'POST', body: m }); setM({ name: '', relation: 'mother', age: '' }); fam.reload(); } catch (err) { toast(err.message, 'err'); }
  };
  const delMember = async (x) => { if (confirm(`${t('remove')} ${x.name}?`)) { try { await api(`/family/${x.id}`, { method: 'DELETE' }); fam.reload(); } catch (e) { toast(e.message, 'err'); } } };
  const addCg = async (e) => {
    e.preventDefault();
    try { await api('/caregivers', { method: 'POST', body: { phone } }); setPhone(''); cg.reload(); toast('✓'); } catch (err) { toast(err.message, 'err'); }
  };
  const delCg = async (id) => { await api(`/caregivers/${id}`, { method: 'DELETE' }); cg.reload(); };

  return (
    <>
      <div className="eyebrow">{t('nav_family')}</div>
      <h1 style={{ fontSize: '2.2rem' }}>One profile per family.</h1>
      <div className="grid g2">
        <div className="card">
          <h3>{t('family')}</h3>
          {fam.loading ? <Loading /> : fam.data?.members.map((x) => (
            <div key={x.id} className="row" style={{ borderBottom: '1px solid var(--line)', padding: '.5rem 0' }}>
              <div style={{ flex: 3 }}><b>{x.name}</b> <span className="muted small">· {x.relation}{x.age ? ` · ${x.age} yrs` : ''}</span></div>
              {x.relation !== 'self' && <button className="btn sm ghost" style={{ flex: 'initial' }} onClick={() => delMember(x)}>{t('remove')}</button>}
            </div>
          ))}
          <form onSubmit={addMember} className="row" style={{ marginTop: '1rem' }}>
            <input required placeholder={t('name')} value={m.name} onChange={(e) => setM({ ...m, name: e.target.value })} />
            <select value={m.relation} onChange={(e) => setM({ ...m, relation: e.target.value })} aria-label={t('relation')}>
              {['mother', 'father', 'spouse', 'son', 'daughter', 'grandparent', 'other'].map((r) => <option key={r}>{r}</option>)}
            </select>
            <input type="number" min="0" max="120" placeholder={t('age')} value={m.age} onChange={(e) => setM({ ...m, age: e.target.value })} style={{ maxWidth: 90 }} />
            <button className="btn" style={{ flex: 'initial' }}>+ {t('add_member')}</button>
          </form>
        </div>

        <div className="card">
          <h3>{t('caregivers')}</h3>
          <p className="small muted">A caregiver (e.g. a son or daughter living elsewhere) can see today's medicines, adherence, latest vitals and upcoming visits. You can remove access anytime.</p>
          {cg.data?.caregivers.map((c) => (
            <div key={c.id} className="row" style={{ padding: '.4rem 0' }}>
              <span style={{ flex: 3 }}>{c.name} <span className="muted small">{c.phone}</span></span>
              <button className="btn sm ghost" style={{ flex: 'initial' }} onClick={() => delCg(c.id)}>{t('remove')}</button>
            </div>
          ))}
          <form onSubmit={addCg} className="row" style={{ marginTop: '.6rem' }}>
            <input required inputMode="numeric" placeholder={t('caregiver_phone')} value={phone} onChange={(e) => setPhone(e.target.value)} />
            <button className="btn" style={{ flex: 'initial' }}>{t('add_caregiver')}</button>
          </form>

          <h3 style={{ marginTop: '1.5rem' }}>{t('caring_for')}</h3>
          {cg.data?.caring_for.length ? cg.data.caring_for.map((c) => (
            <div key={c.id} className="row" style={{ padding: '.4rem 0' }}>
              <span style={{ flex: 3 }}>{c.name}</span>
              <button className="btn sm" style={{ flex: 'initial' }} onClick={() => setViewing(c)}>{t('view')}</button>
            </div>
          )) : <div className="muted small">—</div>}
        </div>
      </div>
      {viewing && <CaregiverView owner={viewing} onClose={() => setViewing(null)} />}
    </>
  );
}

export default function Family() {
  return <RequireLogin><Inner /></RequireLogin>;
}
