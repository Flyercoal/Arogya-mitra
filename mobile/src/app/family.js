// Family profiles + caregiver-shared access.
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { api, fmtDate, fmtTime } from '../lib/api';
import { useApp } from '../lib/store';
import { Bars, Btn, C, Card, Chip, ErrorBox, Field, H2, Loading, Muted, NeedLogin, Row, Screen, Sheet, T, useApi } from '../lib/ui';
import { LevelChip } from './vitals';

const RELATIONS = ['spouse', 'child', 'parent', 'sibling', 'grandparent', 'other'];

export default function Family() {
  const { t, user } = useApp();
  const fam = useApi(user ? '/family' : null, [user?.id]);
  const cg = useApi(user ? '/caregivers' : null, [user?.id]);
  const [add, setAdd] = useState(false);
  const [m, setM] = useState({ name: '', relation: 'child', age: '' });
  const [phone, setPhone] = useState('');
  const [view, setView] = useState(null);

  if (!user) return <Screen stack><NeedLogin /></Screen>;

  const addMember = async () => {
    try { await api('/family', { method: 'POST', body: m }); setAdd(false); setM({ name: '', relation: 'child', age: '' }); fam.reload(); } catch (e) { Alert.alert('', e.message); }
  };
  const delMember = (x) => Alert.alert(t('remove'), x.name, [{ text: t('cancel') }, {
    text: t('remove'), style: 'destructive', onPress: async () => { try { await api(`/family/${x.id}`, { method: 'DELETE' }); fam.reload(); } catch (e) { Alert.alert('', e.message); } },
  }]);
  const addCaregiver = async () => {
    try { await api('/caregivers', { method: 'POST', body: { phone } }); setPhone(''); cg.reload(); } catch (e) { Alert.alert('', e.message); }
  };
  const delCaregiver = async (id) => { await api(`/caregivers/${id}`, { method: 'DELETE' }).catch(() => {}); cg.reload(); };
  const openView = async (ownerId) => {
    try { setView(await api(`/caregivers/${ownerId}/overview`)); } catch (e) { Alert.alert('', e.message); }
  };

  return (
    <Screen stack onRefresh={() => { fam.reload(); cg.reload(); }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <H2>{t('family')}</H2>
        <Btn small kind="terra" title={`+ ${t('add_member')}`} onPress={() => setAdd(true)} />
      </Row>
      {fam.loading ? <Loading /> : fam.error ? <ErrorBox error={fam.error} onRetry={fam.reload} /> : fam.data.members.map((x) => (
        <Card key={x.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <T bold>{x.name}</T>
              <Muted>{x.relation}{x.age ? ` · ${x.age} yrs` : ''}</Muted>
            </View>
            {x.relation !== 'self' && <Btn small kind="ghost" title={t('remove')} onPress={() => delMember(x)} />}
          </Row>
        </Card>
      ))}

      <H2 style={{ marginTop: 10 }}>{t('caregivers')}</H2>
      <Muted style={{ marginBottom: 8 }}>A caregiver (e.g. a son working in another city) can see your medicine doses, latest vitals and upcoming visits — nothing else. You can remove access any time.</Muted>
      <Card>
        <Field label={t('caregiver_phone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={14} />
        <Btn small title={t('add_caregiver')} disabled={phone.trim().length < 10} onPress={addCaregiver} style={{ alignSelf: 'flex-start' }} />
      </Card>
      {cg.data?.caregivers.map((c) => (
        <Card key={c.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}><T bold>{c.name}</T><Muted>{c.phone}</Muted></View>
            <Btn small kind="ghost" title={t('remove')} onPress={() => delCaregiver(c.id)} />
          </Row>
        </Card>
      ))}

      {cg.data?.caring_for.length > 0 && (
        <>
          <H2 style={{ marginTop: 10 }}>{t('caring_for')}</H2>
          {cg.data.caring_for.map((c) => (
            <Card key={c.id} tone="cream">
              <Row style={{ justifyContent: 'space-between' }}>
                <T bold style={{ flex: 1 }}>{c.name}</T>
                <Btn small title={t('view')} onPress={() => openView(c.user_id)} />
              </Row>
            </Card>
          ))}
        </>
      )}

      <Sheet visible={add} title={t('add_member')} onClose={() => setAdd(false)}>
        <Field label={t('name')} value={m.name} onChangeText={(v) => setM({ ...m, name: v })} />
        <Muted style={{ marginBottom: 6 }}>{t('relation')}</Muted>
        <Row wrap gap={6} style={{ marginBottom: 12 }}>{RELATIONS.map((r) => <Chip key={r} label={r} on={m.relation === r} onPress={() => setM({ ...m, relation: r })} />)}</Row>
        <Field label={t('age')} value={m.age} onChangeText={(v) => setM({ ...m, age: v.replace(/\D/g, '') })} keyboardType="number-pad" maxLength={3} />
        <Btn title={t('save')} disabled={!m.name.trim()} onPress={addMember} />
      </Sheet>

      <Sheet visible={!!view} title={view?.owner.name || ''} onClose={() => setView(null)}>
        {view && (
          <>
            <Card tone="green">
              <T color={C.cream} size={13}>{t('adherence_7d')}</T>
              <T size={30} serif color={C.white}>{view.adherence.rate ?? '—'}%</T>
              <Bars days={view.adherence.days} light />
            </Card>
            <H2>{t('reminders_today')}</H2>
            {view.today.length === 0 ? <Muted>{t('no_doses')}</Muted> : view.today.map((d) => (
              <Row key={d.reminder_id + d.time} style={{ justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderColor: C.line }}>
                <T style={{ flex: 1 }}>{fmtTime(d.time)} · {d.medicine}{d.member_name ? ` (${d.member_name})` : ''}</T>
                <Chip label={d.status} tone={d.status === 'taken' ? 'ok' : d.status === 'due' || d.status === 'skipped' ? 'terra' : undefined} />
              </Row>
            ))}
            <H2 style={{ marginTop: 14 }}>{t('nav_vitals')} · {t('latest')}</H2>
            {!view.vitals?.length ? <Muted>{t('no_readings')}</Muted> : view.vitals.map((x) => (
              <Row key={x.id} style={{ justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderColor: C.line }}>
                <View style={{ flex: 1 }}>
                  <T>{t(`vital_${x.kind}`)} · <T bold>{x.display}</T></T>
                  <Muted size={12}>{x.member_name} · {fmtDate(x.measured_at.slice(0, 10))}</Muted>
                </View>
                <LevelChip level={x.level} />
              </Row>
            ))}
            <H2 style={{ marginTop: 14 }}>{t('upcoming')}</H2>
            {view.upcoming.length === 0 ? <Muted>{t('no_bookings')}</Muted> : view.upcoming.map((b) => (
              <Card key={b.id}><T bold>{b.clinic_name}</T><Muted>{fmtDate(b.date)} · {fmtTime(b.time)} · {b.patient_name}</Muted></Card>
            ))}
          </>
        )}
      </Sheet>
    </Screen>
  );
}
