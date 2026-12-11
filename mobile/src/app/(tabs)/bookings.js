import { useState } from 'react';
import { Alert, Linking, Pressable } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { api, todayStr, fmtTime, fmtDate } from '../../lib/api';
import { useApp } from '../../lib/store';
import { Btn, C, Card, Chip, ErrorBox, Field, H1, Loading, Muted, NeedLogin, Row, Screen, Sheet, T, useApi } from '../../lib/ui';

const tone = { confirmed: 'ok', completed: undefined, cancelled: 'terra', no_show: 'terra' };

function Item({ b, onChange }) {
  const { t, specLabel } = useApp();
  const [rating, setRating] = useState(null);
  const cancel = () => Alert.alert(t('cancel_booking'), `${b.clinic_name}\n${fmtDate(b.date)} ${fmtTime(b.time)}`, [
    { text: 'No' },
    { text: t('cancel'), style: 'destructive', onPress: async () => { try { await api(`/bookings/${b.id}/cancel`, { method: 'POST' }); onChange(); } catch (e) { Alert.alert('', e.message); } } },
  ]);
  const rate = async () => {
    try { await api(`/bookings/${b.id}/rate`, { method: 'POST', body: rating }); setRating(null); onChange(); } catch (e) { Alert.alert('', e.message); }
  };
  return (
    <Card>
      <Row wrap gap={6}>
        <Chip label={t(`status_${b.status}`)} tone={tone[b.status]} />
        {b.mode === 'video' && <Chip label={`🎥 ${t('video_consult')}`} tone="mustard" />}
        <Muted size={12}>#{b.id}</Muted>
      </Row>
      <Pressable onPress={() => router.push(`/clinic/${b.clinic_id}`)}>
        <T size={17} bold color={C.green} style={{ marginTop: 6 }}>{b.clinic_name}</T>
      </Pressable>
      <Muted>{specLabel(b.specialty)} · {b.clinic_address}</Muted>
      <T bold style={{ marginTop: 4 }}>{fmtDate(b.date)} · {fmtTime(b.time)} — {b.patient_name}</T>
      <Row wrap gap={6} style={{ marginTop: 10 }}>
        {b.status === 'confirmed' && b.video_link && <Btn small icon="🎥" title={t('join_video')} onPress={() => Linking.openURL(b.video_link)} />}
        {b.status === 'confirmed' && b.mode !== 'video' && <Btn small kind="ghost" icon="🧭" title={t('directions')} onPress={() => Linking.openURL(`geo:${b.lat},${b.lng}?q=${b.lat},${b.lng}(${encodeURIComponent(b.clinic_name)})`)} />}
        {b.status === 'confirmed' && b.clinic_phone && <Btn small kind="ghost" icon="📞" title={t('call_clinic')} onPress={() => Linking.openURL(`tel:${b.clinic_phone}`)} />}
        {b.status === 'confirmed' && <Btn small kind="ghost" title={t('cancel')} onPress={cancel} />}
        {b.status === 'completed' && !b.rated && <Btn small kind="terra" icon="★" title={t('rate_visit')} onPress={() => setRating({ stars: 5, comment: '' })} />}
      </Row>
      <Sheet visible={!!rating} title={t('rate_visit')} onClose={() => setRating(null)}>
        <Row gap={4} style={{ marginBottom: 12 }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} onPress={() => setRating({ ...rating, stars: n })} hitSlop={6} accessibilityLabel={`${n} stars`}>
              <T size={36} color={n <= (rating?.stars || 0) ? C.mustard : C.line}>★</T>
            </Pressable>
          ))}
        </Row>
        <Field placeholder="Comment (optional)" value={rating?.comment || ''} onChangeText={(v) => setRating({ ...rating, comment: v })} />
        <Btn title={t('submit')} onPress={rate} />
      </Sheet>
    </Card>
  );
}

function Inner() {
  const { t } = useApp();
  const { data, error, loading, reload } = useApi('/bookings');
  const [tab, setTab] = useState('upcoming');
  useFocusEffect(useCallback(() => { reload(); }, [reload]));
  const today = todayStr();
  const list = (data?.bookings || []).filter((b) => (tab === 'upcoming') === (b.status === 'confirmed' && b.date >= today));
  if (tab === 'upcoming') list.reverse();
  return (
    <Screen onRefresh={reload}>
      <H1>{t('nav_bookings')}</H1>
      <Row gap={6} style={{ marginBottom: 12 }}>
        <Chip label={t('upcoming')} on={tab === 'upcoming'} onPress={() => setTab('upcoming')} />
        <Chip label={t('past')} on={tab === 'past'} onPress={() => setTab('past')} />
      </Row>
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : list.length ? list.map((b) => <Item key={b.id} b={b} onChange={reload} />) : (
        <Card><Muted>{t('no_bookings')}</Muted><Btn small kind="ghost" title={`${t('nav_find')} →`} onPress={() => router.push('/')} style={{ marginTop: 8, alignSelf: 'flex-start' }} /></Card>
      )}
    </Screen>
  );
}

export default function Bookings() {
  const { user, ready } = useApp();
  if (ready && !user) return <Screen><NeedLogin /></Screen>;
  return <Inner />;
}
