import { useEffect, useMemo, useRef, useState } from 'react';
import { api, todayStr } from '../api.js';
import { useApp } from '../store.jsx';
import { ErrorBox, Loading, Modal, RequireLogin, useApi } from '../ui.jsx';

const KINDS = ['bp', 'sugar', 'weight', 'pulse', 'spo2'];
const CONTEXTS = ['fasting', 'after_meal', 'random'];
// Series colours (validated for colour-blind separation on the card surface).
const SERIES = ['#257de0', '#f47230'];
// A dashed guide at the top of the usual range, so a reader can see when a line crosses it.
const GUIDES = { bp: [[140, 'High 140'], [90, 'High 90']], pulse: [[100, '100']], spo2: [[95, '95%']] };
const LEVEL_ICON = { normal: '✓', raised: '↑', high: '▲', low: '▼', urgent: '⚠' };
const LEVEL_CLASS = { normal: 'verified', raised: 'mustard', high: 'terra', low: 'terra', urgent: 'urgent' };

const nowLocal = () => {
  const d = new Date();
  return `${todayStr(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const toDate = (s) => new Date(s.replace(' ', 'T'));
const fmtWhen = (s) => toDate(s).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export function LevelChip({ level }) {
  const { t } = useApp();
  if (!level || level === 'none') return null;
  return <span className={`chip ${LEVEL_CLASS[level]}`}>{LEVEL_ICON[level]} {t(`level_${level}`)}</span>;
}

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/** Line chart over time; one line (two for blood pressure). Crosshair + tooltip on hover. */
function TrendChart({ kind, readings, unit }) {
  const { t } = useApp();
  const [ref, W] = useWidth();
  const [hover, setHover] = useState(null);
  const H = 230;
  const pad = { l: 40, r: 70, t: 14, b: 26 };
  const pts = useMemo(() => [...readings].sort((a, b) => a.measured_at.localeCompare(b.measured_at)), [readings]);
  const series = kind === 'bp'
    ? [{ key: 'value1', name: t('systolic').split(' (')[0], short: 'Top' }, { key: 'value2', name: t('diastolic').split(' (')[0], short: 'Bottom' }]
    : [{ key: 'value1', name: t(`vital_${kind}`), short: '' }];

  if (pts.length < 2) return <div className="empty small">{pts.length ? 'Add one more reading to see a trend.' : t('no_readings')}</div>;

  const xs = pts.map((p) => toDate(p.measured_at).getTime());
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const vals = pts.flatMap((p) => series.map((s) => p[s.key]));
  const guides = GUIDES[kind] || [];
  let lo = Math.min(...vals, ...guides.map((g) => g[0])), hi = Math.max(...vals, ...guides.map((g) => g[0]));
  const span = hi - lo || 1;
  const step = [1, 2, 5, 10, 20, 25, 50, 100].find((s) => span / s <= 5) || 100;
  lo = Math.floor((lo - span * 0.05) / step) * step;
  hi = Math.ceil((hi + span * 0.05) / step) * step;
  const X = (v) => pad.l + ((v - x0) / (x1 - x0 || 1)) * (W - pad.l - pad.r);
  const Y = (v) => pad.t + (1 - (v - lo) / (hi - lo || 1)) * (H - pad.t - pad.b);
  const ticks = [];
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(v);
  const dayTicks = [...new Set(pts.map((p) => p.measured_at.slice(0, 10)))];
  const every = Math.ceil(dayTicks.length / Math.max(2, Math.floor((W - pad.l - pad.r) / 70)));

  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - r.left;
    let best = 0;
    xs.forEach((x, i) => { if (Math.abs(X(x) - mx) < Math.abs(X(xs[best]) - mx)) best = i; });
    setHover(best);
  };
  const hp = hover != null ? pts[hover] : null;
  const last = pts[pts.length - 1];

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      {series.length > 1 && (
        <div className="row tight small" style={{ gap: '1rem', marginBottom: '.3rem' }} aria-hidden>
          {series.map((s, i) => <span key={s.key}><span className="legend-swatch" style={{ background: SERIES[i] }} /> {s.name}</span>)}
        </div>
      )}
      <svg width={W} height={H} role="img" aria-label={`${t(`vital_${kind}`)} ${t('trend')}`} onMouseMove={onMove} onMouseLeave={() => setHover(null)} style={{ display: 'block', touchAction: 'pan-y' }}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={Y(v)} y2={Y(v)} stroke="#efe7d8" />
            <text x={pad.l - 6} y={Y(v) + 4} textAnchor="end" fontSize="11" fill="#6b6f68">{v}</text>
          </g>
        ))}
        {dayTicks.map((d, i) => i % every === 0 && (
          <text key={d} x={X(new Date(d + 'T12:00').getTime())} y={H - 6} textAnchor="middle" fontSize="11" fill="#6b6f68">
            {new Date(d + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
          </text>
        ))}
        {guides.map(([v, label]) => (
          <g key={label}>
            <line x1={pad.l} x2={W - pad.r} y1={Y(v)} y2={Y(v)} stroke="#c8553d" strokeDasharray="4 4" strokeWidth="1" opacity=".7" />
            <text x={pad.l + 4} y={Y(v) - 4} fontSize="10" fill="#c8553d">{label}</text>
          </g>
        ))}
        {series.map((s, i) => (
          <g key={s.key}>
            <polyline fill="none" stroke={SERIES[i]} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"
              points={pts.map((p) => `${X(toDate(p.measured_at).getTime())},${Y(p[s.key])}`).join(' ')} />
            {pts.map((p) => (
              <circle key={p.id} cx={X(toDate(p.measured_at).getTime())} cy={Y(p[s.key])} r="4" fill={SERIES[i]} stroke="#fffdf8" strokeWidth="2" />
            ))}
            <text x={W - pad.r + 8} y={Y(last[s.key]) + 4} fontSize="12" fill="#1f2a27" fontWeight="600">
              {last[s.key]}{s.short ? ` ${s.short}` : ''}
            </text>
          </g>
        ))}
        {hp && (
          <g pointerEvents="none">
            <line x1={X(xs[hover])} x2={X(xs[hover])} y1={pad.t} y2={H - pad.b} stroke="#6b6f68" strokeWidth="1" />
            {series.map((s, i) => <circle key={s.key} cx={X(xs[hover])} cy={Y(hp[s.key])} r="6" fill={SERIES[i]} stroke="#fffdf8" strokeWidth="2" />)}
          </g>
        )}
      </svg>
      {hp && (
        <div className="chart-tip" style={{ left: Math.min(W - 170, Math.max(0, X(xs[hover]) + 10)), top: 24 }}>
          <div className="small muted">{fmtWhen(hp.measured_at)}{hp.context ? ` · ${t(`ctx_${hp.context}`)}` : ''}</div>
          <b>{hp.display}</b> <LevelChip level={hp.level} />
          {hp.member_name && <div className="small muted">{hp.member_name}</div>}
        </div>
      )}
      <div className="small muted" style={{ marginTop: '.2rem' }}>{unit}</div>
    </div>
  );
}

function ReadingForm({ kind: initialKind, memberId, members, onClose, onSaved }) {
  const { t, toast } = useApp();
  const [f, setF] = useState({ kind: initialKind || 'bp', value1: '', value2: '', context: 'fasting', measured_at: nowLocal(), member_id: memberId || '', notes: '' });
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { reading } = await api('/vitals', { method: 'POST', body: f });
      toast(`✓ ${reading.display}${reading.level !== 'normal' && reading.level !== 'none' ? ` — ${t(`level_${reading.level}`)}` : ''}`, ['high', 'low', 'urgent'].includes(reading.level) ? 'err' : undefined);
      onSaved(reading);
    } catch (err) { toast(err.message, 'err'); } finally { setBusy(false); }
  };
  const unit = { bp: 'mmHg', sugar: 'mg/dL', weight: 'kg', pulse: 'bpm', spo2: '%' }[f.kind];
  return (
    <Modal title={t('add_reading')} onClose={onClose}>
      <form onSubmit={save}>
        <div className="field">
          <div className="seg" style={{ flexWrap: 'wrap' }}>
            {KINDS.map((k) => <button type="button" key={k} className={f.kind === k ? 'on' : ''} onClick={() => setF({ ...f, kind: k })}>{t(`vital_${k}`)}</button>)}
          </div>
        </div>
        {f.kind === 'bp' ? (
          <div className="row">
            <div className="field"><label>{t('systolic')} · mmHg</label><input required type="number" inputMode="numeric" min="50" max="260" value={f.value1} onChange={(e) => setF({ ...f, value1: e.target.value })} placeholder="120" autoFocus /></div>
            <div className="field"><label>{t('diastolic')} · mmHg</label><input required type="number" inputMode="numeric" min="30" max="160" value={f.value2} onChange={(e) => setF({ ...f, value2: e.target.value })} placeholder="80" /></div>
          </div>
        ) : (
          <div className="field"><label>{t(`vital_${f.kind}`)} · {unit}</label>
            <input required type="number" inputMode="decimal" step={f.kind === 'weight' ? '0.1' : '1'} value={f.value1} onChange={(e) => setF({ ...f, value1: e.target.value })} autoFocus
              placeholder={{ sugar: '110', weight: '62.5', pulse: '72', spo2: '98' }[f.kind]} />
          </div>
        )}
        {f.kind === 'sugar' && (
          <div className="field"><div className="seg">{CONTEXTS.map((c) => <button type="button" key={c} className={f.context === c ? 'on' : ''} onClick={() => setF({ ...f, context: c })}>{t(`ctx_${c}`)}</button>)}</div></div>
        )}
        <div className="row">
          <div className="field"><label>{t('for_whom')}</label>
            <select value={f.member_id} onChange={(e) => setF({ ...f, member_id: e.target.value })}>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.relation})</option>)}
            </select>
          </div>
          <div className="field"><label>{t('measured_at')}</label><input type="datetime-local" max={nowLocal()} value={f.measured_at} onChange={(e) => setF({ ...f, measured_at: e.target.value })} /></div>
        </div>
        <div className="field"><label>{t('notes')}</label><input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="e.g. after walk, missed dose" /></div>
        <p className="small muted">{t('vitals_note')}</p>
        <button className="btn block" disabled={busy}>{t('save')}</button>
      </form>
    </Modal>
  );
}

function Inner() {
  const { t, toast } = useApp();
  const fam = useApi('/family');
  const members = fam.data?.members || [];
  const [memberId, setMemberId] = useState('');
  const [days, setDays] = useState(30);
  const [kind, setKind] = useState('bp');
  const [adding, setAdding] = useState(false);
  useEffect(() => { if (!memberId && members.length) setMemberId(String(members.find((m) => m.relation === 'self')?.id || members[0].id)); }, [members, memberId]);
  const v = useApi(memberId ? `/vitals?member_id=${memberId}&days=${days}` : null, [memberId, days]);
  const readings = (v.data?.readings || []).filter((r) => r.kind === kind);

  const del = async (r) => {
    if (!confirm(`${t('delete')} ${r.display}?`)) return;
    try { await api(`/vitals/${r.id}`, { method: 'DELETE' }); v.reload(); } catch (e) { toast(e.message, 'err'); }
  };

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div><div className="eyebrow">{t('nav_vitals')}</div><h1 style={{ fontSize: '2.2rem', margin: 0 }}>{t('vitals_title')}</h1></div>
        <div style={{ flex: 'initial' }}><button className="btn terra" onClick={() => setAdding(true)}>+ {t('add_reading')}</button></div>
      </div>
      <p className="muted">{t('vitals_sub')}</p>

      <div className="row tight" style={{ gap: '.6rem', margin: '1rem 0' }}>
        <div className="seg" role="tablist" aria-label={t('for_whom')}>
          {members.map((m) => <button key={m.id} className={String(m.id) === memberId ? 'on' : ''} onClick={() => setMemberId(String(m.id))}>{m.name.split(' ')[0]}</button>)}
        </div>
        <div className="seg">
          {[[30, 'last_30d'], [90, 'last_90d']].map(([d, k]) => <button key={d} className={days === d ? 'on' : ''} onClick={() => setDays(d)}>{t(k)}</button>)}
        </div>
      </div>

      <ErrorBox error={v.error} onRetry={v.reload} />
      {v.loading && !v.data ? <Loading /> : v.data && (
        <>
          <div className="grid vit-tiles">
            {KINDS.map((k) => {
              const l = v.data.latest[k];
              return (
                <button key={k} className={`card vit-tile ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)} aria-pressed={kind === k}>
                  <div className="eyebrow" style={{ marginBottom: '.3rem' }}>{t(`vital_${k}`)}</div>
                  {l ? (
                    <>
                      <div className="vit-val">{l.display}</div>
                      <div className="row tight" style={{ gap: '.3rem', marginTop: '.3rem' }}><LevelChip level={l.level} /><span className="small muted">{fmtWhen(l.measured_at)}</span></div>
                    </>
                  ) : <div className="small muted">—</div>}
                </button>
              );
            })}
          </div>

          <div className="split section" style={{ marginTop: '1.2rem' }}>
            <div className="card">
              <h3>{t(`vital_${kind}`)} · {t('trend')}</h3>
              <TrendChart kind={kind} readings={readings} unit={v.data.meta[kind].unit} />
            </div>
            <div className="stack">
              <div className="notice small"><b>{t('reference_ranges')}:</b> {v.data.ranges[kind]}</div>
              <div className="notice small">{t('vitals_note')} {t('vitals_caregiver_note')}</div>
            </div>
          </div>

          <h2 className="section">{t('readings')} · {t(`vital_${kind}`)}</h2>
          {readings.length ? (
            <div className="card" style={{ overflowX: 'auto' }}>
              <table className="tbl">
                <thead><tr><th>{t('measured_at')}</th><th>{t('value')}</th><th>{t('vital_status')}</th><th>{t('notes')}</th><th /></tr></thead>
                <tbody>
                  {readings.map((r) => (
                    <tr key={r.id}>
                      <td>{fmtWhen(r.measured_at)}{r.context ? <div className="small muted">{t(`ctx_${r.context}`)}</div> : null}</td>
                      <td><b>{r.display}</b></td>
                      <td><LevelChip level={r.level} /></td>
                      <td className="small">{r.notes}</td>
                      <td style={{ textAlign: 'right' }}><button className="btn sm ghost" onClick={() => del(r)}>{t('delete')}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <div className="empty">{t('no_readings')}</div>}
        </>
      )}
      {adding && <ReadingForm kind={kind} memberId={memberId} members={members} onClose={() => setAdding(false)}
        onSaved={(r) => { setAdding(false); setKind(r.kind); if (String(r.member_id) !== memberId) setMemberId(String(r.member_id)); else v.reload(); }} />}
    </>
  );
}

export default function Vitals() {
  return <RequireLogin><Inner /></RequireLogin>;
}
