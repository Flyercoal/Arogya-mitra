import { useMemo, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '../../lib/store';
import { getServerUrl, getToken } from '../../lib/api';
import { Btn, C, Card, Chip, ClinicItem, ErrorBox, Eyebrow, Field, H1, Loading, Muted, Row, Screen, Sheet, T, useApi } from '../../lib/ui';
import { SPOKEN_LANG_NAMES, UI_LANGS } from '../../i18n';

export default function Find() {
  const { t, meta, location, locate, chooseCity, specLabel, user, lang, setLang, online, loadMeta } = useApp();
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [spec, setSpec] = useState('');
  const [language, setLanguage] = useState('');
  const [video, setVideo] = useState(false);
  const [cityOpen, setCityOpen] = useState(false);

  const loc = location || (meta?.cities?.[0] ? { lat: meta.cities[0].lat, lng: meta.cities[0].lng, label: meta.cities[0].city } : { lat: 26.8467, lng: 80.9462, label: 'Lucknow' });
  const qs = useMemo(() => {
    const p = [`lat=${loc.lat}`, `lng=${loc.lng}`];
    if (query) p.push(`q=${encodeURIComponent(query)}`);
    if (spec) p.push(`specialty=${spec}`);
    if (language) p.push(`language=${language}`);
    if (video) p.push('video=1');
    return p.join('&');
  }, [loc.lat, loc.lng, query, spec, language, video]);
  const { data, error, loading, reload } = useApi(`/clinics?${qs}`);

  const gps = async () => {
    try { await locate(); } catch (e) { Alert.alert('Location', e.message); }
  };

  return (
    <Screen onRefresh={() => { loadMeta(); reload(); }}>
      <Row style={{ justifyContent: 'space-between', marginBottom: 6 }}>
        <T size={22} serif color={C.green}>Arogya<T size={22} serif color={C.terra} style={{ fontStyle: 'italic' }}>Mitra</T></T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxWidth: 200 }} contentContainerStyle={{ gap: 4 }}>
          {UI_LANGS.map((l) => <Chip key={l.code} label={l.name} on={lang === l.code} onPress={() => setLang(l.code)} />)}
        </ScrollView>
      </Row>
      {!user && <Muted style={{ marginBottom: 6 }}>{t('tagline')}</Muted>}
      <Eyebrow>{t('near_you')} · {loc.label === 'my_location' ? '📍' : loc.label}</Eyebrow>
      <H1>{t('step1')}</H1>

      <Row>
        <View style={{ flex: 1 }}>
          <Field value={q} onChangeText={setQ} placeholder={t('search_placeholder')} returnKeyType="search" onSubmitEditing={() => setQuery(q.trim())} style={{ marginBottom: 0 }} />
        </View>
        <Btn title={t('search')} onPress={() => setQuery(q.trim())} style={{ marginBottom: 12 }} />
      </Row>

      <Row gap={6} style={{ marginBottom: 10 }}>
        <Btn small kind="ghost" icon="📍" title={t('use_my_location')} onPress={gps} />
        <Btn small kind="ghost" icon="🏙️" title={t('city')} onPress={() => setCityOpen(true)} />
        <Btn small kind={video ? 'primary' : 'ghost'} icon="🎥" title={t('video_only')} onPress={() => setVideo(!video)} />
      </Row>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 8 }}>
        <Chip label={t('all_specialties')} on={!spec} onPress={() => setSpec('')} />
        {meta?.specialties.map((s) => <Chip key={s} label={specLabel(s)} on={spec === s} onPress={() => setSpec(spec === s ? '' : s)} />)}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 12 }}>
        <Chip label={t('any_language')} on={!language} onPress={() => setLanguage('')} />
        {meta?.languages.map((l) => <Chip key={l} label={SPOKEN_LANG_NAMES[l]} on={language === l} onPress={() => setLanguage(language === l ? '' : l)} />)}
      </ScrollView>

      {/* AI Doctor: talking 3D doctor (voice + camera), opened in the phone browser, already logged in. */}
      <Card tone="terra" onPress={() => Linking.openURL(`${getServerUrl()}/consult#${getToken() ? `token=${encodeURIComponent(getToken())}&` : ''}lang=${lang}`)}>
        <Eyebrow color={C.white}>🩺 {t('nav_consult')}</Eyebrow>
        <T size={17} serif color={C.white}>{t('consult_title')}</T>
        <T size={13} color={C.white}>{t('consult_point1')}</T>
      </Card>

      <Card tone="green" onPress={() => router.push('/ai')}>
        <Eyebrow color={C.mustard}>{t('nav_ai')}</Eyebrow>
        <T size={17} serif color={C.white}>{t('ai_title')}</T>
        <T size={13} color={C.cream}>{t('ai_route')} →</T>
      </Card>

      {!online && <ErrorBox error={{ status: 0, message: t('error_network') }} onRetry={() => { loadMeta(); reload(); }} />}
      {data?.emergency && (
        <Card tone="terra"><T color={C.white} bold>🚨 {t('ai_emergency')}</T></Card>
      )}
      {data?.matched_specialties?.length > 0 && <Muted style={{ marginBottom: 8 }}>→ {data.matched_specialties.map(specLabel).join(', ')}</Muted>}
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : data && (
        <>
          <Muted style={{ marginBottom: 8 }}>{data.clinics.length} {t('results')}</Muted>
          {data.clinics.length ? data.clinics.map((c) => <ClinicItem key={c.id} c={c} />) : <Muted>{t('no_results')}</Muted>}
          <Muted size={11} style={{ marginTop: 6 }}>Only verified clinics. Sorted by distance — no paid ranking.</Muted>
        </>
      )}

      <Sheet visible={cityOpen} title={t('city')} onClose={() => setCityOpen(false)}>
        {meta?.cities.map((c) => (
          <Pressable key={c.city} onPress={() => { chooseCity(c); setCityOpen(false); }} style={{ paddingVertical: 14, borderBottomWidth: 1, borderColor: C.line }}>
            <T size={16}>{c.city} <Muted>· {c.n} clinics</Muted></T>
          </Pressable>
        ))}
      </Sheet>
    </Screen>
  );
}
