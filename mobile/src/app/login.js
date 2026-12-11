import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { api } from '../lib/api';
import { useApp } from '../lib/store';
import { Btn, C, Card, Chip, Eyebrow, Field, H1, Muted, Row, Screen, T } from '../lib/ui';
import { UI_LANGS } from '../i18n';

const DEMO = [['Riya (patient, Premium)', '9000000002', 'patient123'], ['Aman (caregiver)', '9000000004', 'care123']];

export default function Login() {
  const { t, login, lang } = useApp();
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', phone: '', email: '', password: '', referral_code: '', lang });
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [otpInfo, setOtpInfo] = useState(null); // { channel, demo_code, phone }
  const [otp, setOtp] = useState('');

  const done = async (r) => { await login(r.token, r.user); router.back(); };
  const sendOtp = async () => {
    setBusy(true);
    try {
      const r = await api('/auth/otp', { method: 'POST', body: { phone: f.phone, email: f.email } });
      setOtpInfo({ ...r, phone: f.phone, email: f.email.trim() });
      setOtp('');
    } catch (e) { Alert.alert('', e.message); } finally { setBusy(false); }
  };
  const submit = async () => {
    if (mode === 'register' && !otpInfo) return sendOtp();
    setBusy(true);
    try {
      const r = mode === 'login'
        ? await api('/auth/login', { method: 'POST', body: { phone: f.phone, password: f.password } })
        : await api('/auth/register', { method: 'POST', body: { ...f, phone: otpInfo.phone, email: otpInfo.email, otp, role: 'patient' } });
      await done(r);
    } catch (e) { Alert.alert('', e.message); } finally { setBusy(false); }
  };
  const demo = async (phone, password) => {
    try { await done(await api('/auth/login', { method: 'POST', body: { phone, password } })); } catch (e) { Alert.alert('', e.message); }
  };

  return (
    <Screen stack>
      <H1>{mode === 'login' ? t('login') : t('register')}</H1>
      <Row gap={6} style={{ marginBottom: 14 }}>
        <Chip label={t('login')} on={mode === 'login'} onPress={() => setMode('login')} />
        <Chip label={t('register')} on={mode === 'register'} onPress={() => setMode('register')} />
      </Row>
      {mode === 'register' && <Field label={t('your_name')} value={f.name} onChangeText={(v) => setF({ ...f, name: v })} />}
      <Field label={t('phone')} value={f.phone} onChangeText={(v) => setF({ ...f, phone: v })} editable={!(mode === 'register' && otpInfo)} keyboardType="phone-pad" maxLength={14} placeholder="10-digit mobile" />
      {mode === 'register' && <Field label={t('your_email')} value={f.email} onChangeText={(v) => setF({ ...f, email: v })} editable={!otpInfo} keyboardType="email-address" autoCapitalize="none" autoComplete="email" placeholder="name@gmail.com" />}
      <Field label={t('password')} value={f.password} onChangeText={(v) => setF({ ...f, password: v })} secureTextEntry />
      {mode === 'register' && (
        <>
          <Muted style={{ marginBottom: 6 }}>{t('language')}</Muted>
          <Row wrap gap={6} style={{ marginBottom: 12 }}>{UI_LANGS.map((l) => <Chip key={l.code} label={l.name} on={f.lang === l.code} onPress={() => setF({ ...f, lang: l.code })} />)}</Row>
          <Field label={t('referral_optional')} value={f.referral_code} onChangeText={(v) => setF({ ...f, referral_code: v.toUpperCase() })} autoCapitalize="characters" />
          <Pressable onPress={() => setAgree(!agree)} style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
            <View style={{ width: 22, height: 22, borderRadius: 5, borderWidth: 2, borderColor: C.green, backgroundColor: agree ? C.green : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{agree && <T color={C.white} size={12} bold>✓</T>}</View>
            <T size={13} style={{ flex: 1 }}>I agree to the privacy policy. {t('privacy_note')}</T>
          </Pressable>
          {otpInfo && (
            <>
              <T size={13} bold style={{ marginBottom: 8 }}>
                {otpInfo.channel === 'email' ? `${t('otp_sent')} ${otpInfo.email}. ${t('otp_check_spam')}` : `${t('demo_otp')} ${otpInfo.demo_code}`}
              </T>
              <Field label={t('otp_code')} value={otp} onChangeText={(v) => setOtp(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={6} autoComplete="sms-otp" textContentType="oneTimeCode" />
              <Row gap={16} style={{ marginBottom: 12 }}>
                <Pressable onPress={sendOtp} disabled={busy}><T color={C.green} bold>{t('resend_otp')}</T></Pressable>
                <Pressable onPress={() => { setOtpInfo(null); setOtp(''); }}><T color={C.green} bold>{t('change_number')}</T></Pressable>
              </Row>
            </>
          )}
        </>
      )}
      <Btn title={mode === 'login' ? t('login') : otpInfo ? t('verify_register') : t('send_otp')} onPress={submit} disabled={busy || (mode === 'register' && !agree)} />

      <Card tone="green" style={{ marginTop: 20 }}>
        <Eyebrow color={C.mustard}>{t('demo_accounts')}</Eyebrow>
        {DEMO.map(([label, phone, pw]) => (
          <Pressable key={phone} onPress={() => demo(phone, pw)} style={{ paddingVertical: 10, borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.15)' }}>
            <T color={C.white} bold>{label}</T>
            <T size={12} color={C.cream}>{phone} / {pw}</T>
          </Pressable>
        ))}
      </Card>
      <Muted size={12}>Clinics and the ops team use the website portal.</Muted>
    </Screen>
  );
}
