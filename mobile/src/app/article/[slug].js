// Health article with audio-only mode (expo-speech uses the phone's own text-to-speech engine — no data cost).
import { useEffect, useState } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as Speech from 'expo-speech';
import { useApp } from '../../lib/store';
import { Btn, C, Card, Chip, ErrorBox, Eyebrow, H1, Loading, Muted, Row, Screen, T, useApi } from '../../lib/ui';
import { TTS_LOCALE, UI_LANGS } from '../../i18n';

export default function Article() {
  const { slug } = useLocalSearchParams();
  const { t, lang: uiLang } = useApp();
  const [lang, setLang] = useState(uiLang);
  const [big, setBig] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const { data, error, loading, reload } = useApi(`/articles/${slug}?lang=${lang}`, [lang]);
  useEffect(() => () => { Speech.stop(); }, []);

  const listen = () => {
    if (speaking) { Speech.stop(); setSpeaking(false); return; }
    const a = data.article;
    Speech.speak(`${a.title}. ${a.body.replace(/\n+/g, ' ')}`, {
      language: TTS_LOCALE[a.lang] || 'en-IN',
      rate: 0.92,
      onDone: () => setSpeaking(false),
      onStopped: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
    setSpeaking(true);
  };

  if (loading) return <Screen stack><Loading /></Screen>;
  if (error) return <Screen stack><ErrorBox error={error} onRetry={reload} /></Screen>;
  const a = data.article;
  const size = big ? 21 : 16;
  return (
    <Screen stack>
      <Stack.Screen options={{ title: t('health_info') }} />
      <Eyebrow>{a.category.replace(/-/g, ' ')} · {a.read_minutes} {t('min_read')}</Eyebrow>
      <H1 style={{ fontSize: big ? 32 : 26 }}>{a.title}</H1>
      <T size={size - 1} color={C.muted} style={{ fontStyle: 'italic', marginBottom: 12 }}>{a.summary}</T>
      <Row wrap gap={6} style={{ marginBottom: 14 }}>
        <Btn small kind="terra" title={speaking ? `⏹ ${t('stop')}` : `🔊 ${t('listen')}`} onPress={listen} />
        <Btn small kind="ghost" title={`${t('text_size')} ${big ? 'A−' : 'A+'}`} onPress={() => setBig(!big)} />
      </Row>
      <Row wrap gap={6} style={{ marginBottom: 14 }}>
        {UI_LANGS.filter((l) => a.available_langs.includes(l.code)).map((l) => (
          <Chip key={l.code} label={l.name} on={a.lang === l.code} onPress={() => { Speech.stop(); setSpeaking(false); setLang(l.code); }} />
        ))}
      </Row>
      {a.body.split('\n\n').map((p, i) => <T key={i} size={size} style={{ marginBottom: 12, lineHeight: size * 1.6 }}>{p}</T>)}
      <Card tone="cream">
        <T size={13}><T bold size={13}>{t('reviewed_by')}:</T> {a.reviewed_by}</T>
        <Muted size={12} style={{ marginTop: 4 }}>{t('not_advice')}</Muted>
      </Card>
      {a.specialty && <Btn title={`${t('nav_find')} →`} onPress={() => router.push('/')} />}
    </Screen>
  );
}
