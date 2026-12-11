import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { api } from '../lib/api';
import { useApp } from '../lib/store';
import { Btn, C, Card, ClinicItem, Eyebrow, Field, H1, H2, Loading, Muted, Screen, T } from '../lib/ui';

export default function AiHelper() {
  const { t, lang, user, location, specLabel, refreshUser } = useApp();
  const [agreed, setAgreed] = useState(false);
  const [consent, setConsent] = useState(!!user?.ai_consent);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(null);
  const [err, setErr] = useState(null);

  const go = async () => {
    setBusy(true); setRes(null); setErr(null);
    try {
      const loc = location || { lat: 26.8467, lng: 80.9462 };
      setRes(await api('/ai/route', { method: 'POST', body: { symptoms: text, lang, consent: true, lat: loc.lat, lng: loc.lng }, timeout: 40000 }));
      if (user && !user.ai_consent) refreshUser();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <Screen stack>
      <Eyebrow>{t('nav_ai')} · optional</Eyebrow>
      <H1>{t('ai_title')}</H1>
      <Muted style={{ marginBottom: 12 }}>{t('ai_intro')}</Muted>

      {!consent ? (
        <Card>
          <T style={{ marginBottom: 4 }}>• Suggests which kind of doctor to see — never a diagnosis or medicine.</T>
          <T style={{ marginBottom: 4 }}>• Emergencies are detected first and sent to 112.</T>
          <T style={{ marginBottom: 10 }}>• Every answer ends with a human booking link.</T>
          <Pressable onPress={() => setAgreed(!agreed)} style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }} accessibilityRole="checkbox" accessibilityState={{ checked: agreed }}>
            <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: C.green, backgroundColor: agreed ? C.green : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{agreed && <T color={C.white} bold>✓</T>}</View>
            <T style={{ flex: 1 }}>{t('ai_consent_text')}</T>
          </Pressable>
          <Btn kind="terra" title={t('ai_agree')} disabled={!agreed} onPress={() => setConsent(true)} />
        </Card>
      ) : (
        <Card>
          <Field value={text} onChangeText={setText} placeholder={t('ai_describe')} multiline numberOfLines={3} maxLength={1000} style={{ minHeight: 80, textAlignVertical: 'top' }} />
          <Btn kind="terra" title={t('ai_route')} disabled={busy || text.trim().length < 3} onPress={go} />
        </Card>
      )}

      {busy && <Loading />}
      {err && <Card tone="cream"><T>{err}</T></Card>}

      {res?.urgency === 'emergency' && (
        <Card tone="terra">
          <H2 style={{ color: C.white }}>🚨 {t('ai_emergency')}</H2>
          <Btn kind="light" title={`📞 ${t('call_112')}`} onPress={() => Linking.openURL('tel:112')} />
          <T size={12} color={C.cream} style={{ marginTop: 8 }}>{res.disclaimer}</T>
        </Card>
      )}

      {res && res.urgency !== 'emergency' && (
        <>
          <Card tone="green">
            <Eyebrow color={C.mustard}>{t('ai_suggested')}</Eyebrow>
            <T size={26} serif color={C.white}>{specLabel(res.specialty)}</T>
            <T color={C.cream} style={{ marginVertical: 6 }}>{res.explanation}</T>
            <T size={13} color={C.cream}>{res.urgency === 'soon' ? `⏱ ${t('urgency_soon')}` : t('urgency_routine')}</T>
            {res.alternatives?.length > 0 && <T size={13} color={C.cream}>{t('ai_also')}: {res.alternatives.map(specLabel).join(', ')}</T>}
            <T size={11} color={C.cream} style={{ marginTop: 6, opacity: 0.75 }}>{res.engine === 'claude' ? `✨ ${t('ai_engine_claude')}` : `⚙️ ${t('ai_engine_rules')}`}</T>
          </Card>
          {res.clinics.map((c) => <ClinicItem key={c.id} c={c} />)}
          {res.articles?.length > 0 && (
            <Card>
              <T bold style={{ marginBottom: 4 }}>{t('related_reading')}</T>
              {res.articles.map((a) => <Pressable key={a.slug} onPress={() => router.push(`/article/${a.slug}`)}><T color={C.green} style={{ textDecorationLine: 'underline', marginVertical: 3 }}>{a.title}</T></Pressable>)}
            </Card>
          )}
          <Card tone="cream" style={{ borderLeftWidth: 4, borderLeftColor: C.mustard }}>
            <T bold size={13}>⚠️ {res.disclaimer}</T>
          </Card>
        </>
      )}
    </Screen>
  );
}
