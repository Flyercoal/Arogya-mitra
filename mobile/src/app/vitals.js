// Vitals tracker: log BP, sugar, weight, pulse, SpO2; see the trend; flags out-of-range values.
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { api, todayStr } from '../lib/api';
import { useApp } from '../lib/store';
import { Btn, C, Card, Chip, ErrorBox, Eyebrow, Field, H2, Loading, Muted, NeedLogin, Row, Screen, Sheet, T, useApi } from '../lib/ui';

const KINDS = ['bp', 'sugar', 'weight', 'pulse', 'spo2'];
const CONTEXTS = ['fasting', 'after_meal', 'random'];
const UNIT = { bp: 'mmHg', sugar: 'mg/dL', weight: 'kg', pulse: 'bpm', spo2: '%' };
// Series colours (validated for colour-blind separation on the card surface).
const SERIES = ['#257de0', '#f47230'];
const LEVEL_ICON = { normal: '✓', raised: '↑', high: '▲', low: '▼', urgent: '⚠' };
const LEVEL_TONE = { normal: 'ok', raised: 'mustard', high: 'terra', low: 'terra', urgent: 'terra' };

const nowStr = () => {
  const d = new Date();
  return `${todayStr(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const toDate = (s) => new Date(s.replace(' ', 'T'));
const fmtWhen = (s) => {
  const d = toDate(s);
  return `${d.getDate()} ${'JanFebMarAprMayJunJulAugSepOctNovDec'.substr(d.getMonth() * 3, 3)}, ${s.slice(11, 16)}`;
};

export function LevelChip({ level }) {
  const { t } = useApp();
  if (!level || level === 'none') return null;
  return <Chip label={`${LEVEL_ICON[level]} ${t(`level_${level}`)}`} tone={LEVEL_TONE[level]} />;
}

/** Line chart built from plain Views (no native SVG module needed in Expo Go). Tap a point for details. */
function TrendChart({ kind, readings, selected, onSelect }) {
  const { t } = useApp();
  const [w, setW] = useState(0);
  const H = 170;
  const padL = 34, padR = 8, padT = 10, padB = 20;
  const pts = useMemo(() => [...readings].sort((a, b) => a.measured_at.localeCompare(b.measured_at)), [readings]);
  const keys = kind === 'bp' ? ['value1', 'value2'] : ['value1'];
  if (pts.length < 2) return <Muted style={{ paddingVertical: 20, textAlign: 'center' }}>{pts.length ? 'Add one more reading to see a trend.' : t('no_readings')}</Muted>;

  const xs = pts.map((p) => toDate(p.measured_at).getTime());
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const vals = pts.flatMap((p) => keys.map((k) => p[k]));
  let lo = Math.min(...vals), hi = Math.max(...vals);
  const span = hi - lo || 1;
  const step = [1, 2, 5, 10, 20, 25, 50, 100].find((s) => span / s <= 4) || 100;
  lo = Math.floor((lo - span * 0.05) / step) * step;
  hi = Math.ceil((hi + span * 0.05) / step) * step;
  const X = (v) => padL + ((v - x0) / (x1 - x0 || 1)) * (w - padL - padR);
  const Y = (v) => padT + (1 - (v - lo) / (hi - lo || 1)) * (H - padT - padB);
  const ticks = [];
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(v);

  const segment = (ax, ay, bx, by, color, key) => {
    const len = Math.hypot(bx - ax, by - ay);
    const ang = Math.atan2(by - ay, bx - ax);
    return <View key={key} pointerEvents="none" style={{ position: 'absolute', left: (ax + bx) / 2 - len / 2, top: (ay + by) / 2 - 1, width: len, height: 2, backgroundColor: color, borderRadius: 1, transform: [{ rotate: `${ang}rad` }] }} />;
  };

  return (
    <View>
      {keys.length > 1 && (
        <Row gap={14} style={{ marginBottom: 6 }}>
          <Row gap={4}><View style={{ width: 14, height: 3, borderRadius: 2, backgroundColor: SERIES[0] }} /><Muted size={12}>{t('systolic').split(' (')[0]}</Muted></Row>
          <Row gap={4}><View style={{ width: 14, height: 3, borderRadius: 2, backgroundColor: SERIES[1] }} /><Muted size={12}>{t('diastolic').split(' (')[0]}</Muted></Row>
        </Row>
      )}
      <View style={{ height: H }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w > 0 && (
          <>
            {ticks.map((v) => (
              <View key={v} pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: Y(v) - 7 }}>
                <Row gap={4}>
                  <T size={10} color={C.muted} style={{ width: padL - 6, textAlign: 'right' }}>{v}</T>
                  <View style={{ flex: 1, height: 1, backgroundColor: '#efe7d8' }} />
                </Row>
              </View>
            ))}
            {keys.map((k, si) => pts.slice(1).map((p, i) => segment(X(xs[i]), Y(pts[i][k]), X(xs[i + 1]), Y(p[k]), SERIES[si], `${k}-${p.id}`)))}
            {keys.map((k, si) => pts.map((p, i) => {
              const on = selected?.id === p.id;
              const r = on ? 7 : 4.5;
              return (
                <Pressable key={`${k}-d-${p.id}`} onPress={() => onSelect(p)} hitSlop={10} accessibilityLabel={`${fmtWhen(p.measured_at)} ${p.display}`}
                  style={{ position: 'absolute', left: X(xs[i]) - r, top: Y(p[k]) - r, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: SERIES[si], borderWidth: 2, borderColor: C.card }} />
              );
            }))}
            <T size={10} color={C.muted} style={{ position: 'absolute', left: padL, bottom: 0 }}>{fmtWhen(pts[0].measured_at).split(',')[0]}</T>
            <T size={10} color={C.muted} style={{ position: 'absolute', right: padR, bottom: 0 }}>{fmtWhen(pts[pts.length - 1].measured_at).split(',')[0]}</T>
          </>
        )}
      </View>
      <Muted size={11} style={{ marginTop: 4 }}>{UNIT[kind]} · tap a point for details</Muted>
    </View>
  );
}

function ReadingForm({ initialKind, memberId, members, onClose, onSaved }) {
  const { t } = useApp();
  const [f, setF] = useState({ kind: initialKind, value1: '', value2: '', context: 'fasting', measured_at: nowStr(), member_id: memberId, notes: '' });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const { reading } = await api('/vitals', { method: 'POST', body: f });
      if (['high', 'low', 'urgent'].includes(reading.level)) Alert.alert(`${reading.display} — ${t(`level_${reading.level}`)}`, reading.note);
      onSaved(reading);
    } catch (e) { Alert.alert('', e.message); } finally { setBusy(false); }
  };
  const num = (v) => v.replace(/[^\d.]/g, '');
  return (
    <Sheet visible title={t('add_reading')} onClose={onClose}>
      <Row wrap gap={6} style={{ marginBottom: 12 }}>{KINDS.map((k) => <Chip key={k} label={t(`vital_${k}`)} on={f.kind === k} onPress={() => setF({ ...f, kind: k })} />)}</Row>
      {f.kind === 'bp' ? (
        <Row>
          <View style={{ flex: 1 }}><Field label={`${t('systolic')}`} value={f.value1} onChangeText={(v) => setF({ ...f, value1: num(v) })} keyboardType="number-pad" placeholder="120" maxLength={3} /></View>
          <View style={{ flex: 1 }}><Field label={`${t('diastolic')}`} value={f.value2} onChangeText={(v) => setF({ ...f, value2: num(v) })} keyboardType="number-pad" placeholder="80" maxLength={3} /></View>
        </Row>
      ) : (
        <Field label={`${t(`vital_${f.kind}`)} · ${UNIT[f.kind]}`} value={f.value1} onChangeText={(v) => setF({ ...f, value1: num(v) })}
          keyboardType={f.kind === 'weight' ? 'decimal-pad' : 'number-pad'} placeholder={{ sugar: '110', weight: '62.5', pulse: '72', spo2: '98' }[f.kind]} maxLength={5} />
      )}
      {f.kind === 'sugar' && <Row wrap gap={6} style={{ marginBottom: 12 }}>{CONTEXTS.map((c) => <Chip key={c} label={t(`ctx_${c}`)} on={f.context === c} onPress={() => setF({ ...f, context: c })} />)}</Row>}
      <Muted style={{ marginBottom: 6 }}>{t('for_whom')}</Muted>
      <Row wrap gap={6} style={{ marginBottom: 12 }}>{members.map((m) => <Chip key={m.id} label={m.name.split(' ')[0]} on={String(f.member_id) === String(m.id)} onPress={() => setF({ ...f, member_id: m.id })} />)}</Row>
      <Field label={`${t('measured_at')} (YYYY-MM-DD HH:MM)`} value={f.measured_at} onChangeText={(v) => setF({ ...f, measured_at: v })} keyboardType="numbers-and-punctuation" />
      <Field label={t('notes')} value={f.notes} onChangeText={(v) => setF({ ...f, notes: v })} placeholder="e.g. after walk" />
      <Muted size={12} style={{ marginBottom: 10 }}>{t('vitals_note')}</Muted>
      <Btn title={t('save')} onPress={save} disabled={busy || !f.value1 || (f.kind === 'bp' && !f.value2)} />
    </Sheet>
  );
}

export default function Vitals() {
  const { t, user } = useApp();
  const fam = useApi(user ? '/family' : null, [user?.id]);
  const members = fam.data?.members || [];
  const [memberId, setMemberId] = useState(null);
  const [kind, setKind] = useState('bp');
  const [selected, setSelected] = useState(null);
  const [adding, setAdding] = useState(false);
  useEffect(() => { if (!memberId && members.length) setMemberId(members.find((m) => m.relation === 'self')?.id || members[0].id); }, [members, memberId]);
  const v = useApi(user && memberId ? `/vitals?member_id=${memberId}&days=90` : null, [memberId]);
  const readings = (v.data?.readings || []).filter((r) => r.kind === kind);

  if (!user) return <Screen stack><NeedLogin /></Screen>;

  const del = (r) => Alert.alert(t('delete'), r.display, [{ text: t('cancel') }, {
    text: t('delete'), style: 'destructive', onPress: async () => { try { await api(`/vitals/${r.id}`, { method: 'DELETE' }); setSelected(null); v.reload(); } catch (e) { Alert.alert('', e.message); } },
  }]);

  return (
    <Screen stack onRefresh={v.reload}>
      <Row style={{ justifyContent: 'space-between' }}>
        <H2 style={{ flex: 1 }}>{t('vitals_title')}</H2>
        <Btn small kind="terra" title={`+ ${t('add_reading')}`} onPress={() => setAdding(true)} />
      </Row>
      <Muted style={{ marginBottom: 10 }}>{t('vitals_sub')}</Muted>
      <Row wrap gap={6} style={{ marginBottom: 12 }}>
        {members.map((m) => <Chip key={m.id} label={m.name.split(' ')[0]} on={memberId === m.id} onPress={() => { setMemberId(m.id); setSelected(null); }} />)}
      </Row>

      <ErrorBox error={v.error} onRetry={v.reload} />
      {v.loading && !v.data ? <Loading /> : v.data && (
        <>
          <Row wrap gap={8} style={{ marginBottom: 4 }}>
            {KINDS.map((k) => {
              const l = v.data.latest[k];
              return (
                <Pressable key={k} onPress={() => { setKind(k); setSelected(null); }} accessibilityRole="button" accessibilityState={{ selected: kind === k }}
                  style={{ width: '48%', backgroundColor: C.card, borderWidth: kind === k ? 2 : 1, borderColor: kind === k ? C.green : C.line, borderRadius: 14, padding: 10, marginBottom: 0 }}>
                  <Eyebrow>{t(`vital_${k}`)}</Eyebrow>
                  {l ? (
                    <>
                      <T size={18} serif color={C.green}>{l.display}</T>
                      <Row wrap gap={4} style={{ marginTop: 4 }}><LevelChip level={l.level} /></Row>
                      <Muted size={11} style={{ marginTop: 2 }}>{fmtWhen(l.measured_at)}</Muted>
                    </>
                  ) : <Muted>—</Muted>}
                </Pressable>
              );
            })}
          </Row>

          <Card style={{ marginTop: 12 }}>
            <T bold color={C.green} style={{ marginBottom: 6 }}>{t(`vital_${kind}`)} · {t('trend')} ({t('last_90d')})</T>
            <TrendChart kind={kind} readings={readings} selected={selected} onSelect={setSelected} />
            {selected && (
              <View style={{ marginTop: 10, padding: 10, backgroundColor: C.cream, borderRadius: 10 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <T bold>{selected.display}</T><LevelChip level={selected.level} />
                </Row>
                <Muted>{fmtWhen(selected.measured_at)}{selected.context ? ` · ${t(`ctx_${selected.context}`)}` : ''}</Muted>
                {selected.note ? <T size={13} style={{ marginTop: 4 }}>{selected.note}</T> : null}
              </View>
            )}
          </Card>

          <Card tone="cream">
            <T bold size={13}>{t('reference_ranges')}</T>
            <T size={13}>{v.data.ranges[kind]}</T>
            <Muted size={12} style={{ marginTop: 6 }}>{t('vitals_note')} {t('vitals_caregiver_note')}</Muted>
          </Card>

          <H2 style={{ marginTop: 6 }}>{t('readings')}</H2>
          {readings.length === 0 ? <Muted>{t('no_readings')}</Muted> : readings.map((r) => (
            <Card key={r.id}>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  <T bold>{r.display}</T>
                  <Muted>{fmtWhen(r.measured_at)}{r.context ? ` · ${t(`ctx_${r.context}`)}` : ''}{r.notes ? ` · ${r.notes}` : ''}</Muted>
                </View>
                <LevelChip level={r.level} />
                <Btn small kind="ghost" title="✕" onPress={() => del(r)} />
              </Row>
            </Card>
          ))}
        </>
      )}
      {adding && memberId && (
        <ReadingForm initialKind={kind} memberId={memberId} members={members} onClose={() => setAdding(false)}
          onSaved={(r) => { setAdding(false); setKind(r.kind); setSelected(null); if (r.member_id !== memberId) setMemberId(r.member_id); else v.reload(); }} />
      )}
    </Screen>
  );
}
