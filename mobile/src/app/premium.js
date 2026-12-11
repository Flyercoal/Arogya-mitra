// Family Premium (₹149/yr): shared family calendar + health records.
// [MOCK PAYMENT] — the subscribe call records a mock payment; Razorpay/UPI would plug in here.
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { api, fmtDate, fmtTime, todayStr } from '../lib/api';
import { useApp } from '../lib/store';
import { Btn, C, Card, Chip, ErrorBox, Eyebrow, Field, H1, Loading, Muted, NeedLogin, Row, Screen, Sheet, T, useApi } from '../lib/ui';

const KINDS = ['note', 'prescription', 'lab', 'vaccination'];

export default function Premium() {
  const { t, user, setUser, meta } = useApp();
  const premium = !!user?.premium;
  const cal = useApi(premium ? '/calendar' : null, [premium]);
  const rec = useApi(premium ? '/records' : null, [premium]);
  const fam = useApi(premium ? '/family' : null, [premium]);
  const [tab, setTab] = useState('calendar');
  const [add, setAdd] = useState(false);
  const [r, setR] = useState({ title: '', kind: 'note', date: todayStr(), notes: '', member_id: null });

  if (!user) return <Screen stack><NeedLogin /></Screen>;

  const buy = () => Alert.alert(t('premium'), `₹${meta?.premium_price || 149} / year — demo payment (no money is charged).`, [
    { text: t('cancel') },
    { text: 'Pay (mock)', onPress: async () => { try { const x = await api('/premium/subscribe', { method: 'POST' }); setUser(x.user); } catch (e) { Alert.alert('', e.message); } } },
  ]);
  const save = async () => {
    try { await api('/records', { method: 'POST', body: { ...r, member_id: r.member_id || undefined } }); setAdd(false); setR({ title: '', kind: 'note', date: todayStr(), notes: '', member_id: null }); rec.reload(); cal.reload(); } catch (e) { Alert.alert('', e.message); }
  };
  const del = async (id) => { await api(`/records/${id}`, { method: 'DELETE' }).catch(() => {}); rec.reload(); };

  return (
    <Screen stack onRefresh={() => { cal.reload(); rec.reload(); }}>
      <Card tone="green">
        <Eyebrow color={C.mustard}>{t('premium')}</Eyebrow>
        <T color={C.cream} style={{ marginBottom: 8 }}>{t('premium_desc')}</T>
        {premium
          ? <T bold color={C.white}>⭐ {t('premium_active')} {fmtDate(user.premium_until)}</T>
          : <Btn kind="light" title={t('buy_premium')} onPress={buy} style={{ alignSelf: 'flex-start' }} />}
        <T size={12} color={C.cream} style={{ marginTop: 8, opacity: 0.8 }}>Tip: invite family with your referral code — both of you get 30 days free.</T>
      </Card>

      {!premium ? (
        <Card tone="cream">
          <H1 style={{ fontSize: 20 }}>What you get</H1>
          <T>📅 One calendar for every family member's visits and medicines</T>
          <T>📁 Prescriptions, lab reports and vaccination notes in one place</T>
          <T>👪 Works with caregiver sharing</T>
        </Card>
      ) : (
        <>
          <Row gap={6} style={{ marginBottom: 12 }}>
            <Chip label={`📅 ${t('calendar')}`} on={tab === 'calendar'} onPress={() => setTab('calendar')} />
            <Chip label={`📁 ${t('records')}`} on={tab === 'records'} onPress={() => setTab('records')} />
          </Row>

          {tab === 'calendar' && (cal.loading ? <Loading /> : cal.error ? <ErrorBox error={cal.error} onRetry={cal.reload} /> : cal.data.days
            .filter((d) => d.bookings.length || d.records.length || d.date === todayStr())
            .map((d) => (
              <Card key={d.date}>
                <T bold color={C.green}>{d.date === todayStr() ? 'Today · ' : ''}{fmtDate(d.date)}</T>
                {d.bookings.map((b) => <T key={'b' + b.id}>🩺 {fmtTime(b.time)} {b.clinic_name} — {b.patient_name}</T>)}
                {d.records.map((h) => <T key={'r' + h.id}>📁 {h.title}</T>)}
                {d.doses.length > 0 && <Muted>💊 {d.doses.length} doses · {[...new Set(d.doses.map((x) => x.medicine))].join(', ')}</Muted>}
              </Card>
            )))}

          {tab === 'records' && (
            <>
              <Btn small kind="terra" title={`+ ${t('add_record')}`} onPress={() => setAdd(true)} style={{ alignSelf: 'flex-start', marginBottom: 12 }} />
              {rec.loading ? <Loading /> : rec.error ? <ErrorBox error={rec.error} onRetry={rec.reload} /> : rec.data.records.map((h) => (
                <Card key={h.id}>
                  <Row style={{ alignItems: 'flex-start' }}>
                    <View style={{ flex: 1 }}>
                      <T bold>{h.title}</T>
                      <Muted>{h.kind} · {fmtDate(h.date)}{h.member_name ? ` · ${h.member_name}` : ''}</Muted>
                      {h.notes ? <T size={13} style={{ marginTop: 4 }}>{h.notes}</T> : null}
                    </View>
                    <Btn small kind="ghost" title={t('delete')} onPress={() => del(h.id)} />
                  </Row>
                </Card>
              ))}
            </>
          )}
        </>
      )}

      <Sheet visible={add} title={t('add_record')} onClose={() => setAdd(false)}>
        <Field label={t('title')} value={r.title} onChangeText={(v) => setR({ ...r, title: v })} maxLength={120} />
        <Row wrap gap={6} style={{ marginBottom: 12 }}>{KINDS.map((k) => <Chip key={k} label={k} on={r.kind === k} onPress={() => setR({ ...r, kind: k })} />)}</Row>
        <Muted style={{ marginBottom: 6 }}>{t('for_whom')}</Muted>
        <Row wrap gap={6} style={{ marginBottom: 12 }}>
          {fam.data?.members.map((m) => {
            const v = m.relation === 'self' ? null : m.id;
            return <Chip key={m.id} label={m.name} on={r.member_id === v} onPress={() => setR({ ...r, member_id: v })} />;
          })}
        </Row>
        <Field label={`${t('date')} (YYYY-MM-DD)`} value={r.date} onChangeText={(v) => setR({ ...r, date: v })} maxLength={10} />
        <Field label={t('notes')} value={r.notes} onChangeText={(v) => setR({ ...r, notes: v })} multiline style={{ minHeight: 70, textAlignVertical: 'top' }} />
        <Btn title={t('save')} disabled={!r.title.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)} onPress={save} />
      </Sheet>
    </Screen>
  );
}
