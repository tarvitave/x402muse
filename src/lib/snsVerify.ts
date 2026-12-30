import { createVerify } from 'crypto';

// Verifies that a message really came from Amazon SNS, following
// https://docs.aws.amazon.com/sns/latest/dg/sns-verify-signature-of-message.html
// Without this, anyone could post fake bounces and complaints to the webhook, or
// make the server fetch an arbitrary SubscribeURL.

const SNS_HOST = /^sns\.[a-z0-9-]+\.amazonaws\.com(\.cn)?$/;

const NOTIFICATION_FIELDS = ['Message', 'MessageId', 'Subject', 'Timestamp', 'TopicArn', 'Type'];
const SUBSCRIPTION_FIELDS = ['Message', 'MessageId', 'SubscribeURL', 'Timestamp', 'Token', 'TopicArn', 'Type'];

const certCache = new Map<string, string>();

export function isSnsUrl(value: unknown, requirePem = false): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && SNS_HOST.test(url.hostname) && (!requirePem || url.pathname.endsWith('.pem'));
  } catch {
    return false;
  }
}

async function getCertificate(url: string): Promise<string> {
  const cached = certCache.get(url);
  if (cached) return cached;
  const res = await fetch(url, { redirect: 'error' });
  if (!res.ok) throw new Error(`certificate fetch failed: ${res.status}`);
  const pem = await res.text();
  if (!pem.includes('BEGIN CERTIFICATE')) throw new Error('not a certificate');
  certCache.set(url, pem);
  return pem;
}

export async function verifySnsMessage(body: Record<string, unknown>): Promise<{ ok: boolean; reason?: string }> {
  const type = body['Type'];
  const fields =
    type === 'Notification' ? NOTIFICATION_FIELDS
    : type === 'SubscriptionConfirmation' || type === 'UnsubscribeConfirmation' ? SUBSCRIPTION_FIELDS
    : null;
  if (!fields) return { ok: false, reason: 'unknown message type' };

  const expectedTopic = process.env.SES_SNS_TOPIC_ARN;
  if (expectedTopic && body['TopicArn'] !== expectedTopic) {
    return { ok: false, reason: 'unexpected topic' };
  }

  const certUrl = body['SigningCertURL'];
  if (!isSnsUrl(certUrl, true)) return { ok: false, reason: 'certificate URL is not an SNS URL' };

  const version = body['SignatureVersion'];
  const algorithm = version === '1' ? 'RSA-SHA1' : version === '2' ? 'RSA-SHA256' : null;
  if (!algorithm) return { ok: false, reason: 'unsupported signature version' };

  const signature = body['Signature'];
  if (typeof signature !== 'string') return { ok: false, reason: 'missing signature' };

  let toSign = '';
  for (const key of fields) {
    const value = body[key];
    if (value === undefined || value === null) {
      if (key === 'Subject') continue; // optional for notifications
      return { ok: false, reason: `missing ${key}` };
    }
    toSign += `${key}\n${String(value)}\n`;
  }

  try {
    const pem = await getCertificate(certUrl);
    const verifier = createVerify(algorithm);
    verifier.update(toSign, 'utf8');
    return verifier.verify(pem, signature, 'base64') ? { ok: true } : { ok: false, reason: 'bad signature' };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : 'verification error' };
  }
}
