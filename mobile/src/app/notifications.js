// Outbox of SMS / WhatsApp / in-app messages. Without Twilio keys the server logs them
// here instead of sending ("local-log"), so the whole flow is visible in a local pilot.
import { useApp } from '../lib/store';
import { C, Card, Chip, ErrorBox, Loading, Muted, NeedLogin, Row, Screen, T, useApi } from '../lib/ui';

const ICON = { sms: '💬', whatsapp: '🟢', in_app: '🔔' };

export default function Notifications() {
  const { t, user } = useApp();
  const { data, error, loading, reload } = useApi(user ? '/notifications' : null, [user?.id]);
  if (!user) return <Screen stack><NeedLogin /></Screen>;
  return (
    <Screen stack onRefresh={reload}>
      <Muted style={{ marginBottom: 10 }}>{t('notifications')}</Muted>
      {loading ? <Loading /> : error ? <ErrorBox error={error} onRetry={reload} /> : data.notifications.length === 0 ? <Muted>—</Muted> : data.notifications.map((n) => (
        <Card key={n.id}>
          <Row gap={6} wrap style={{ marginBottom: 4 }}>
            <Chip label={`${ICON[n.channel] || '•'} ${n.channel}`} />
            <Chip label={n.provider === 'twilio' ? 'sent via Twilio' : n.provider} tone={n.status === 'failed' ? 'terra' : n.provider === 'twilio' ? 'ok' : 'mustard'} />
            <Muted size={11}>{n.created_at?.replace('T', ' ').slice(0, 16)}</Muted>
          </Row>
          <T color={C.ink}>{n.body}</T>
        </Card>
      ))}
    </Screen>
  );
}
