// Email (sign-up OTP codes).
//
// [EXTERNAL API — OPTIONAL] Brevo transactional email API (free plan: 300 emails/day,
//   any recipient). Uses HTTPS, not SMTP, because free hosts such as Render block the
//   SMTP ports. Enabled when BREVO_API_KEY and MAIL_FROM are set in server/.env.
//   MAIL_FROM must be a sender address verified in Brevo (Senders, domains & dedicated IPs).
// [LOCAL DEFAULT] Without those keys nothing is emailed; the sign-up screen shows a
//   clearly labelled demo code instead.
const KEY = process.env.BREVO_API_KEY;
const FROM = process.env.MAIL_FROM;
const FROM_NAME = process.env.MAIL_FROM_NAME || 'ArogyaMitra';

export const emailEnabled = !!(KEY && FROM);

/** Send one email. Throws if the provider refuses it. The body is never logged. */
export async function sendEmail(to, subject, text, html) {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: FROM_NAME, email: FROM },
      to: [{ email: to }],
      subject,
      textContent: text,
      htmlContent: html || undefined,
    }),
  });
  if (!res.ok) throw new Error(`Brevo ${res.status}: ${(await res.text()).slice(0, 200)}`);
  console.log(`[email:sent] → ${to.replace(/^(.).*(@.*)$/, '$1***$2')} :: ${subject.replace(/\d{6}/, '******')}`);
}
