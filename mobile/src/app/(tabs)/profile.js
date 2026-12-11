import { useState } from 'react';
import { Alert, Pressable, Share, Switch, View } from 'react-native';
import { router } from 'expo-router';
import { api, getServerUrl, setToken } from '../../lib/api';
import { cancelAllAlarms } from '../../lib/notifications';
import { useApp } from '../../lib/store';
import { Btn, C, Card, Chip, Eyebrow, H1, H2, Muted, NeedLogin, Row, Screen, T, useApi } from '../../lib/ui';
import { UI_LANGS } from '../../i18n';

function Toggle({ label, value, onChange }) {
  return (
    <Row style={{ justifyContent: 'space-between', paddingVertical: 8 }}>
      <T style={{ flex: 1 }}>{label}</T>
      <Switch value={!!value} onValueChange={onChange} trackColor={{ true: C.sage, false: C.line }} thumbColor={value ? C.green : '#fff'} />
    </Row>
  );
}

function Link({ icon, label, to }) {
  return (
    <Pressable onPress={() => router.push(to)} style={{ paddingVertical: 14, borderBottomWidth: 1, borderColor: C.line, flexDirection: 'row' }}>
      <T style={{ flex: 1 }}>{icon}  {label}</T><T color={C.muted}>›</T>
    </Pressable>
  );
}

export default function Profile() {
  const { t, user, setUser, lang, setLang, largeText, toggleLarge, logout, ready } = useApp();
  const me = useApi(user ? '/me' : null, [user?.id]);
  const [nps, setNps] = useState(null);
  const [npsDone, setNpsDone] = useState(false);

  const patch = async (body) => {
    try { const r = await api('/me', { method: 'PATCH', body }); setUser(r.user); } catch (e) { Alert.alert('', e.message); }
  };
  const exportData = async () => {
    try { const d = await api('/me/export'); await Share.share({ title: 'My ArogyaMitra data', message: JSON.stringify(d, null, 2) }); } catch (e) { Alert.alert('', e.message); }
  };
  const del = () => Alert.alert(t('delete_account'), t('delete_confirm'), [
    { text: 'No' },
    { text: t('delete'), style: 'destructive', onPress: async () => { try { await api('/me', { method: 'DELETE' }); await setToken(null); await cancelAllAlarms(); setUser(null); } catch (e) { Alert.alert('', e.message); } } },
  ]);

  const common = (
    <Card>
      <H2>{t('settings')}</H2>
      <Muted style={{ marginBottom: 6 }}>{t('language')}</Muted>
      <Row wrap gap={6} style={{ marginBottom: 8 }}>{UI_LANGS.map((l) => <Chip key={l.code} label={l.name} on={lang === l.code} onPress={() => setLang(l.code)} />)}</Row>
      <Toggle label={t('large_text')} value={largeText} onChange={toggleLarge} />
      <Link icon="🖥️" label={`${t('server_url')} · ${getServerUrl() || ''}`} to="/server" />
    </Card>
  );

  if (ready && !user) return <Screen><H1>{t('nav_profile')}</H1><NeedLogin />{common}</Screen>;
  if (!user) return <Screen />;

  if (user.role !== 'patient') return (
    <Screen>
      <H1>{user.name}</H1>
      <Card tone="cream"><T>The Android app is for patients and families. Clinic and admin tools are on the website: {getServerUrl()}/{user.role === 'clinic' ? 'portal' : 'admin'}</T></Card>
      {common}
      <Btn kind="ghost" title={t('nav_logout')} onPress={logout} />
    </Screen>
  );

  return (
    <Screen onRefresh={me.reload}>
      <H1>{user.name}</H1>
      <Muted style={{ marginBottom: 12 }}>{user.phone}{user.premium ? ' · ⭐ Premium' : ''}</Muted>

      <Card>
        <Link icon="❤️" label={t('vitals_title')} to="/vitals" />
        <Link icon="👪" label={t('nav_family')} to="/family" />
        <Link icon="⭐" label={`${t('premium')}${user.premium ? ' ✓' : ''}`} to="/premium" />
        <Link icon="📨" label={t('nav_notifications')} to="/notifications" />
        <Link icon="✨" label={t('nav_ai')} to="/ai" />
      </Card>

      <Card tone="green">
        <Eyebrow color={C.mustard}>Referral beats</Eyebrow>
        <T size={13} color={C.cream}>{t('referral_code')}</T>
        <T size={26} serif color={C.white} style={{ letterSpacing: 3 }}>{user.referral_code}</T>
        <T size={13} color={C.cream} style={{ marginVertical: 6 }}>{t('referral_desc')}{me.data ? ` · ${me.data.referrals} joined` : ''}</T>
        <Btn small kind="light" title="Share invite" onPress={() => Share.share({ message: `Join me on ArogyaMitra — find verified clinics & never miss a dose. Use my code ${user.referral_code} for 30 days of free Premium.` })} style={{ alignSelf: 'flex-start' }} />
      </Card>

      {common}

      <Card>
        <H2>Notifications & privacy</H2>
        <Toggle label={t('sms_reminders')} value={user.sms_reminders} onChange={(v) => patch({ sms_reminders: v })} />
        <Toggle label={t('whatsapp_updates')} value={user.whatsapp_opt_in} onChange={(v) => patch({ whatsapp_opt_in: v })} />
        <Toggle label={t('ai_consent_setting')} value={user.ai_consent} onChange={(v) => patch({ ai_consent: v })} />
        <Muted size={12} style={{ marginVertical: 8 }}>{t('privacy_note')}</Muted>
        <Row gap={6} wrap>
          <Btn small kind="ghost" icon="⬇" title={t('export_data')} onPress={exportData} />
          <Btn small kind="terra" title={t('delete_account')} onPress={del} />
        </Row>
      </Card>

      <Card>
        <T bold style={{ marginBottom: 8 }}>{t('nps_q')}</T>
        {npsDone ? <T>{t('thanks')}</T> : (
          <>
            <Row wrap gap={4}>
              {Array.from({ length: 11 }, (_, i) => (
                <Pressable key={i} onPress={() => setNps(i)} style={{ width: 34, height: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: nps === i ? C.terra : C.cream }}>
                  <T bold color={nps === i ? C.white : C.green}>{i}</T>
                </Pressable>
              ))}
            </Row>
            <Btn small title={t('submit')} disabled={nps == null} onPress={async () => { await api('/nps', { method: 'POST', body: { score: nps } }).catch(() => {}); setNpsDone(true); }} style={{ marginTop: 10, alignSelf: 'flex-start' }} />
          </>
        )}
      </Card>

      <View style={{ marginTop: 6 }}><Btn kind="ghost" title={t('nav_logout')} onPress={logout} /></View>
      <Muted size={11} style={{ textAlign: 'center', marginTop: 16 }}>ArogyaMitra AI · “{t('tagline')}”</Muted>
    </Screen>
  );
}
