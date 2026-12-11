// Points the app at the locally hosted ArogyaMitra API (laptop on the same Wi-Fi).
import { useState } from 'react';
import { api, defaultServerUrl, getServerUrl, setServerUrl } from '../lib/api';
import { useApp } from '../lib/store';
import { Btn, C, Card, Field, H2, Muted, Row, Screen, T } from '../lib/ui';

export default function Server() {
  const { t, loadMeta, refreshUser } = useApp();
  const [url, setUrl] = useState(getServerUrl() || defaultServerUrl());
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);

  const test = async () => {
    setBusy(true); setRes(null);
    try {
      await setServerUrl(url.trim());
      const h = await api('/health', { timeout: 6000 });
      setRes({ ok: true, h });
      await Promise.all([loadMeta(), refreshUser()]);
    } catch (e) { setRes({ ok: false, msg: e.message }); } finally { setBusy(false); }
  };

  return (
    <Screen stack>
      <Muted style={{ marginBottom: 12 }}>
        Run `npm run server` on your laptop. It prints its Wi-Fi address (e.g. http://192.168.1.5:4000). Phone and laptop must be on the same Wi-Fi, and Windows Firewall must allow port 4000.
      </Muted>
      <Field label={t('server_url')} value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
      <Row gap={6} wrap>
        <Btn title={busy ? '…' : 'Save & test'} onPress={test} disabled={busy} />
        <Btn kind="ghost" title="Reset to auto" onPress={() => setUrl(defaultServerUrl())} />
      </Row>
      {res && (res.ok ? (
        <Card tone="cream" style={{ marginTop: 14, borderLeftWidth: 4, borderLeftColor: C.ok }}>
          <H2>✅ Connected</H2>
          <T>AI routing: {res.h.integrations.ai.engine === 'claude' ? `Claude API (${res.h.integrations.ai.model})` : 'local rule engine'}</T>
          <T>SMS: {res.h.integrations.sms} · WhatsApp: {res.h.integrations.whatsapp}</T>
          <T>Video: {res.h.integrations.video}</T>
          <T>Payments: {res.h.integrations.payments}</T>
        </Card>
      ) : (
        <Card tone="cream" style={{ marginTop: 14, borderLeftWidth: 4, borderLeftColor: C.terra }}><T>{res.msg}</T></Card>
      ))}
    </Screen>
  );
}
