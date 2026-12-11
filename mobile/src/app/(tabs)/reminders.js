import { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { api, todayStr, fmtTime } from '../../lib/api';
import { useApp } from '../../lib/store';
import { scheduleSnooze } from '../../lib/notifications';
import { Bars, Btn, C, Card, Chip, ErrorBox, Eyebrow, Field, H1, H2, Loading, Muted, NeedLogin, Row, Screen, Sheet, T, useApi } from '../../lib/ui';

const MEALS = ['before', 'after', 'with', 'any'];
const QUICK_TIMES = ['07:00', '08:00', '09:00', '13:00', '14:00', '18:00', '20:00', '21:00', '22:00'];

function ReminderForm({ initial, members, onClose, onSaved }) {
  const { t } = useApp();
  const [f, setF] = useState(initial);
  const [custom, setCustom] = useState('');
  const toggleTime = (tm) => setF({ ...f, times: f.times.includes(tm) ? f.times.filter((x) => x !== tm) : [...f.times, tm].sort() });
  const addCustom = () => {
    const m = custom.trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m || +m[1] > 23 || +m[2] > 59) return Alert.alert('', 'Use 24-hour HH:MM, e.g. 19:30');
    toggleTime(`${m[1].padStart(2, '0')}:${m[2]}`);
    setCustom('');
  };
  const save = async () => {
    try {
      const body = { ...f, member_id: f.member_id || null, end_date: f.end_date || null };
      if (f.id) await api(`/reminders/${f.id}`, { method: 'PATCH', body });
      else await api('/reminders', { method: 'POST', body });
      onSaved();
    } catch (e) { Alert.alert('', e.message); }
  };
  return (
    <Sheet visible title={f.id ? t('edit') : t('add_reminder')} onClose={onClose}>
      <Field label={t('medicine')} value={f.medicine} onChangeText={(v) => setF({ ...f, medicine: v })} placeholder="e.g. Metformin" />
      <Field label={t('dose')} value={f.dose || ''} onChangeText={(v) => setF({ ...f, dose: v })} placeholder="e.g. 500 mg / 1 tablet" />
      <Muted style={{ marginBottom: 6 }}>{t('meal')}</Muted>
      <Row wrap gap={6} style={{ marginBottom: 12 }}>{MEALS.map((m) => <Chip key={m} label={t(`meal_${m}`)} on={f.meal === m} onPress={() => setF({ ...f, meal: m })} />)}</Row>
      <Muted style={{ marginBottom: 6 }}>{t('times')}</Muted>
      <Row wrap gap={6} style={{ marginBottom: 8 }}>
        {[...new Set([...QUICK_TIMES, ...f.times])].sort().map((tm) => <Chip key={tm} label={fmtTime(tm)} on={f.times.includes(tm)} onPress={() => toggleTime(tm)} />)}
      </Row>
      <Row style={{ marginBottom: 8 }}>
        <View style={{ flex: 1 }}><Field value={custom} onChangeText={setCustom} placeholder="Other time HH:MM" keyboardType="numbers-and-punctuation" /></View>
        <Btn small kind="ghost" title={`+ ${t('add_time')}`} onPress={addCustom} style={{ marginBottom: 12 }} />
      </Row>
      <Muted style={{ marginBottom: 6 }}>{t('for_whom')}</Muted>
      <Row wrap gap={6} style={{ marginBottom: 12 }}>
        {members.map((m) => <Chip key={m.id} label={m.name} on={String(f.member_id) === String(m.id)} onPress={() => setF({ ...f, member_id: m.id })} />)}
      </Row>
      <Field label={t('end_date') + ' (YYYY-MM-DD)'} value={f.end_date || ''} onChangeText={(v) => setF({ ...f, end_date: v })} placeholder="optional" />
      <Field label={t('notes')} value={f.notes || ''} onChangeText={(v) => setF({ ...f, notes: v })} />
      <Muted size={12} style={{ marginBottom: 10 }}>Enter the medicine exactly as prescribed. ArogyaMitra never suggests medicines or doses.</Muted>
      <Btn title={t('save')} onPress={save} disabled={!f.medicine || !f.times.length} />
    </Sheet>
  );
}

function Inner() {
  const { t, syncAlarms } = useApp();
  const today = useApi('/reminders/today');
  const all = useApi('/reminders');
  const adh = useApi('/reminders/adherence');
  const fam = useApi('/family');
  const [editing, setEditing] = useState(null);
  const [alarms, setAlarms] = useState(null);
  const reloadAll = useCallback(async () => {
    today.reload(); all.reload(); adh.reload();
    setAlarms(await syncAlarms());
  }, [today.reload, all.reload, adh.reload, syncAlarms]); // eslint-disable-line react-hooks/exhaustive-deps
  useFocusEffect(useCallback(() => { today.reload(); adh.reload(); }, [today.reload, adh.reload])); // eslint-disable-line react-hooks/exhaustive-deps

  const log = async (d, status) => {
    try {
      await api(`/reminders/${d.reminder_id}/log`, { method: 'POST', body: { date: d.date, time: d.time, status } });
      if (status === 'snoozed') await scheduleSnooze({ reminder_id: d.reminder_id, time: d.time, medicine: d.medicine });
      today.reload(); adh.reload();
    } catch (e) { Alert.alert('', e.message); }
  };
  const selfId = fam.data?.members.find((m) => m.relation === 'self')?.id;
  const newForm = () => setEditing({ medicine: '', dose: '', meal: 'after', times: ['08:00'], member_id: selfId || '', start_date: todayStr(), end_date: '', notes: '' });

  return (
    <Screen onRefresh={reloadAll}>
      <Row style={{ justifyContent: 'space-between' }}>
        <H1 style={{ flex: 1 }}>{t('reminders_today')}</H1>
        <Btn small kind="terra" title={`+ ${t('add_reminder')}`} onPress={newForm} />
      </Row>
      <ErrorBox error={today.error} onRetry={reloadAll} />
      <Card>
        {today.loading && !today.data ? <Loading /> : today.data?.doses.length ? today.data.doses.map((d) => (
          <View key={`${d.reminder_id}-${d.time}`} style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: C.line, borderStyle: 'dashed', backgroundColor: d.status === 'due' ? C.terraSoft : 'transparent', marginHorizontal: -14, paddingHorizontal: 14 }}>
            <Row style={{ alignItems: 'flex-start' }}>
              <T size={18} serif color={C.green} style={{ width: 84 }}>{fmtTime(d.time)}</T>
              <View style={{ flex: 1 }}>
                <T bold>{d.medicine} <Muted>{d.dose}</Muted></T>
                <Muted>{t(`meal_${d.meal}`)}{d.member_name ? ` · ${d.member_name}` : ''}</Muted>
              </View>
              {d.status === 'taken' && <Chip label={`✓ ${t('taken')}`} tone="ok" />}
              {d.status === 'skipped' && <Chip label={t('skipped')} tone="terra" />}
              {d.status === 'due' && <Chip label={t('due_now')} tone="terra" />}
              {d.status === 'snoozed' && <Chip label={t('snoozed')} tone="mustard" />}
            </Row>
            {!['taken', 'skipped'].includes(d.status) && (
              <Row gap={6} style={{ marginTop: 8, marginLeft: 84 }}>
                <Btn small title={`✓ ${t('taken')}`} onPress={() => log(d, 'taken')} />
                {d.status === 'due' && <Btn small kind="ghost" title={t('snooze')} onPress={() => log(d, 'snoozed')} />}
                <Btn small kind="ghost" title={t('skip')} onPress={() => log(d, 'skipped')} />
              </Row>
            )}
          </View>
        )) : <Muted>{t('no_doses')}</Muted>}
      </Card>

      {adh.data && (
        <Card tone="green">
          <Eyebrow color={C.mustard}>{t('adherence_7d')}</Eyebrow>
          <T size={36} serif color={C.white}>{adh.data.rate ?? '—'}%</T>
          <T size={12} color={C.cream} style={{ marginBottom: 8 }}>{adh.data.taken} / {adh.data.scheduled}</T>
          <Bars days={adh.data.days} light />
        </Card>
      )}
      <Card onPress={() => router.push('/vitals')} tone="cream">
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}><T bold color={C.green}>❤️ {t('vitals_title')}</T><Muted>{t('vital_bp')} · {t('vital_sugar')} · {t('vital_weight')}</Muted></View>
          <T size={20} color={C.muted}>›</T>
        </Row>
      </Card>
      <Muted size={12} style={{ marginBottom: 12 }}>🔔 Alarms are set on this phone and ring even offline. {alarms != null ? `${alarms} daily alarms active.` : ''}</Muted>

      <H2>{t('all_reminders')}</H2>
      {all.data?.reminders.map((r) => (
        <Card key={r.id} style={{ opacity: r.active ? 1 : 0.55 }}>
          <T bold size={16}>{r.medicine} <Muted>{r.dose}</Muted></T>
          <Muted>{r.member_name} · {t(`meal_${r.meal}`)}</Muted>
          <Row wrap gap={4} style={{ marginVertical: 6 }}>{r.times.map((x) => <Chip key={x} label={fmtTime(x)} />)}</Row>
          <Row gap={6}>
            <Btn small kind="ghost" title={t('edit')} onPress={() => setEditing({ ...r, member_id: r.member_id || '' })} />
            <Btn small kind="ghost" title={r.active ? t('pause') : t('resume')} onPress={async () => { await api(`/reminders/${r.id}`, { method: 'PATCH', body: { active: !r.active } }); reloadAll(); }} />
            <Btn small kind="ghost" title={t('delete')} onPress={() => Alert.alert(t('delete'), r.medicine, [{ text: 'No' }, { text: t('delete'), style: 'destructive', onPress: async () => { await api(`/reminders/${r.id}`, { method: 'DELETE' }); reloadAll(); } }])} />
          </Row>
        </Card>
      ))}
      {editing && <ReminderForm initial={editing} members={fam.data?.members || []} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reloadAll(); }} />}
    </Screen>
  );
}

export default function Reminders() {
  const { user, ready } = useApp();
  if (ready && !user) return <Screen><NeedLogin /></Screen>;
  return <Inner />;
}
