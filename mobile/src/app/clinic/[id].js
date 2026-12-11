import { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { api, todayStr, addDays, fmtTime, fmtDate } from '../../lib/api';
import { useApp } from '../../lib/store';
import { Btn, C, Card, Chip, ErrorBox, Eyebrow, Field, H1, H2, Loading, Muted, Row, Screen, Sheet, T, swatch, useApi } from '../../lib/ui';
import { SPOKEN_LANG_NAMES } from '../../i18n';

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function ClinicDetail() {
  const { id } = useLocalSearchParams();
  const { t, user, location, specLabel } = useApp();
  const qs = location ? `?lat=${location.lat}&lng=${location.lng}` : '';
  const { data, error, loading, reload } = useApi(`/clinics/${id}${qs}`);
  const [date, setDate] = useState(todayStr());
  const slots = useApi(`/clinics/${id}/slots?date=${date}`, [date]);
  const fam = useApi(user?.role === 'patient' ? '/family' : null, [user?.id]);
  const [time, setTime] = useState(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ member_id: null, mode: 'in_person', reason: '' });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  useEffect(() => { setTime(null); }, [date]);

  if (loading) return <Screen stack><Loading /></Screen>;
  if (error) return <Screen stack><ErrorBox error={error} onRetry={reload} /></Screen>;
  const c = data.clinic;
  const dates = Array.from({ length: 14 }, (_, i) => addDays(todayStr(), i));

  const book = async () => {
    setBusy(true);
    try {
      const { booking } = await api('/bookings', { method: 'POST', body: { clinic_id: c.id, date, time, ...form, member_id: form.member_id || undefined } });
      setOpen(false);
      setDone(booking);
      slots.reload();
    } catch (e) {
      Alert.alert('', e.message);
      if (e.status === 409) { setOpen(false); setTime(null); slots.reload(); }
    } finally { setBusy(false); }
  };

  return (
    <Screen stack>
      <Stack.Screen options={{ title: c.name }} />
      <Row gap={12} style={{ alignItems: 'flex-start', marginBottom: 10 }}>
        <View style={{ width: 56, height: 56, borderRadius: 12, backgroundColor: swatch(c.id), alignItems: 'center', justifyContent: 'center' }}><T size={24} serif color={C.white}>{c.name[0]}</T></View>
        <View style={{ flex: 1 }}>
          <Eyebrow>{specLabel(c.specialty)}</Eyebrow>
          <H1 style={{ fontSize: 24 }}>{c.name}</H1>
          <Row wrap gap={4}>
            {c.verified && <Chip label={`✓ ${t('verified')}`} tone="ok" />}
            {c.rating && <Chip label={`★ ${c.rating} (${c.rating_count})`} />}
            {c.distance_km != null && <Chip label={`${c.distance_km} ${t('km_away')}`} />}
          </Row>
        </View>
      </Row>

      <Card>
        <T><T bold>{c.doctor_name}</T> <Muted>{c.qualifications}</Muted></T>
        <Muted>Reg. {c.registration_no}</Muted>
        <T style={{ marginTop: 6 }}>{t('fee')}: <T bold>{c.fee ? `₹${c.fee}` : t('free')}</T> <Muted>(at clinic)</Muted></T>
        <T>{t('hours')}: {fmtTime(c.open_time)} – {fmtTime(c.close_time)}</T>
        <Muted>{c.days.map((d) => DAY[d]).join(', ')}</Muted>
        <T style={{ marginTop: 6 }}>{t('languages_spoken')}: {c.languages.map((l) => SPOKEN_LANG_NAMES[l]).join(', ')}</T>
        {c.insurance.length > 0 && <T>{t('insurance')}: {c.insurance.join(', ')}</T>}
        <Muted style={{ marginTop: 6 }}>{c.address}</Muted>
        <Row gap={6} wrap style={{ marginTop: 10 }}>
          {c.phone && <Btn small kind="ghost" icon="📞" title={t('call_clinic')} onPress={() => Linking.openURL(`tel:${c.phone}`)} />}
          <Btn small kind="ghost" icon="🧭" title={t('directions')} onPress={() => Linking.openURL(`geo:${c.lat},${c.lng}?q=${c.lat},${c.lng}(${encodeURIComponent(c.name)})`)} />
        </Row>
      </Card>

      <H2>{t('book_slot')}</H2>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 10 }}>
        {dates.map((d) => {
          const dt = new Date(d + 'T00:00');
          const on = d === date;
          const closed = !c.days.includes(dt.getDay());
          return (
            <Pressable key={d} onPress={() => setDate(d)} style={{ width: 58, paddingVertical: 8, borderRadius: 10, alignItems: 'center', borderWidth: 1, borderColor: on ? C.green : C.line, backgroundColor: on ? C.green : C.white, opacity: closed ? 0.4 : 1 }}>
              <T size={11} color={on ? C.cream : C.muted}>{DAY[dt.getDay()]}</T>
              <T size={18} bold color={on ? C.white : C.ink}>{dt.getDate()}</T>
            </Pressable>
          );
        })}
      </ScrollView>
      {slots.loading ? <Loading /> : !slots.data?.open ? <Muted style={{ marginBottom: 12 }}>{slots.data?.reason || t('no_slots')}</Muted> : (
        <Row wrap gap={6} style={{ marginBottom: 14 }}>
          {slots.data.slots.map((s) => (
            <Pressable key={s.time} disabled={!s.available} onPress={() => setTime(s.time)}
              style={{ width: '23%', paddingVertical: 9, borderRadius: 8, alignItems: 'center', borderWidth: 1, borderColor: time === s.time ? C.terra : C.line, backgroundColor: time === s.time ? C.terra : C.white, opacity: s.available ? 1 : 0.3 }}>
              <T size={12} color={time === s.time ? C.white : C.ink} style={!s.available ? { textDecorationLine: 'line-through' } : null}>{fmtTime(s.time)}</T>
            </Pressable>
          ))}
        </Row>
      )}
      {user?.role === 'patient'
        ? <Btn kind="terra" title={`${t('book')}${time ? ' · ' + fmtTime(time) : ''}`} disabled={!time} onPress={() => { setForm({ member_id: null, mode: 'in_person', reason: '' }); setOpen(true); }} />
        : <Btn title={t('login_to_book')} onPress={() => router.push('/login')} />}

      <Sheet visible={open} title={t('confirm_booking')} onClose={() => setOpen(false)}>
        <T bold>{c.name}</T>
        <T style={{ marginBottom: 12 }}>{fmtDate(date)} · {time && fmtTime(time)}</T>
        <Muted style={{ marginBottom: 6 }}>{t('booking_for')}</Muted>
        <Row wrap gap={6} style={{ marginBottom: 12 }}>
          {fam.data?.members.map((m) => {
            const v = m.relation === 'self' ? null : m.id;
            return <Chip key={m.id} label={`${m.name} (${m.relation})`} on={form.member_id === v} onPress={() => setForm({ ...form, member_id: v })} />;
          })}
        </Row>
        {c.video_consult && (
          <Row gap={6} style={{ marginBottom: 12 }}>
            <Chip label={`🏥 ${t('in_person')}`} on={form.mode === 'in_person'} onPress={() => setForm({ ...form, mode: 'in_person' })} />
            <Chip label={`🎥 ${t('video_consult')}`} on={form.mode === 'video'} onPress={() => setForm({ ...form, mode: 'video' })} />
          </Row>
        )}
        <Field label={t('reason_optional')} value={form.reason} onChangeText={(v) => setForm({ ...form, reason: v })} maxLength={300} />
        <Btn kind="terra" title={busy ? '…' : t('confirm_booking')} disabled={busy} onPress={book} />
      </Sheet>

      <Sheet visible={!!done} title={t('booking_confirmed')} onClose={() => setDone(null)}>
        {done && (
          <>
            <T size={17}>✅ #{done.id} · {done.patient_name}</T>
            <T>{c.name}</T>
            <T bold style={{ marginBottom: 10 }}>{fmtDate(done.date)} · {fmtTime(done.time)}</T>
            <Card tone="cream"><T>📱 {t('sms_whatsapp_sent')}</T></Card>
            {done.video_link && <Btn icon="🎥" title={t('join_video')} onPress={() => Linking.openURL(done.video_link)} style={{ marginBottom: 8 }} />}
            <Btn title={t('nav_bookings')} onPress={() => { setDone(null); router.push('/(tabs)/bookings'); }} />
          </>
        )}
      </Sheet>
    </Screen>
  );
}
