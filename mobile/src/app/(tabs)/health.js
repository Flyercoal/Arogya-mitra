import { useState } from 'react';
import { ScrollView } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '../../lib/store';
import { C, Card, Chip, ErrorBox, Eyebrow, Field, H1, Loading, Muted, Screen, T, useApi } from '../../lib/ui';

export default function Health() {
  const { t, lang } = useApp();
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');
  const { data, error, loading, reload } = useApi(`/articles?lang=${lang}${cat ? `&category=${cat}` : ''}`, [lang, cat]);
  const list = (data?.articles || []).filter((a) => !q || `${a.title} ${a.summary}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Screen onRefresh={reload}>
      <H1>{t('health_info')}</H1>
      <Muted style={{ marginBottom: 10 }}>{t('not_advice')}</Muted>
      <Card tone="green" onPress={() => router.push('/ai')}>
        <Eyebrow color={C.mustard}>{t('nav_ai')}</Eyebrow>
        <T size={17} serif color={C.white}>{t('ai_title')}</T>
      </Card>
      <Field value={q} onChangeText={setQ} placeholder={t('search')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 12 }}>
        <Chip label={t('all_topics')} on={!cat} onPress={() => setCat('')} />
        {data?.categories.map((c) => <Chip key={c} label={c.replace(/-/g, ' ')} on={cat === c} onPress={() => setCat(c)} />)}
      </ScrollView>
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : list.map((a) => {
        const em = a.category === 'emergency';
        return (
          <Card key={a.slug} tone={em ? 'terra' : undefined} onPress={() => router.push(`/article/${a.slug}`)}>
            <Eyebrow color={em ? C.white : undefined}>{a.category.replace(/-/g, ' ')} · {a.read_minutes} {t('min_read')} · 🔊</Eyebrow>
            <T size={17} serif bold color={em ? C.white : C.green}>{a.title}</T>
            <T size={13} color={em ? C.cream : C.muted}>{a.summary}</T>
            {a.lang !== lang && <Muted size={11}>(English)</Muted>}
          </Card>
        );
      })}
    </Screen>
  );
}
