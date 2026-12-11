import { useApp } from '../store.jsx';
import { Loading, RequireLogin, useApi } from '../ui.jsx';

function Inner() {
  const { t } = useApp();
  const { data, loading } = useApi('/notifications');
  return (
    <>
      <div className="eyebrow">{t('nav_notifications')}</div>
      <h1 style={{ fontSize: '2.2rem' }}>{t('notifications')}</h1>
      <p className="small muted">Without Twilio keys the server runs in local mode: SMS and WhatsApp messages are stored here instead of being sent to your phone.</p>
      {loading ? <Loading /> : (
        <div className="stack">
          {data?.notifications.length ? data.notifications.map((n) => (
            <div key={n.id} className="card flat">
              <div className="row tight" style={{ gap: '.4rem' }}>
                <span className={`chip ${n.channel === 'whatsapp' ? 'verified' : n.channel === 'sms' ? 'mustard' : ''}`}>{n.channel.toUpperCase()}</span>
                <span className="chip">{n.provider === 'twilio' ? `Twilio · ${n.status}` : 'local outbox'}</span>
                <span className="muted small">{new Date(n.created_at + 'Z').toLocaleString('en-IN')}</span>
              </div>
              <div style={{ marginTop: '.4rem' }}>{n.body}</div>
            </div>
          )) : <div className="empty">—</div>}
        </div>
      )}
    </>
  );
}

export default function Notifications() {
  return <RequireLogin><Inner /></RequireLogin>;
}
