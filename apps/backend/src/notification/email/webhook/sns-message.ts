import { createVerify, type KeyObject, X509Certificate } from 'node:crypto';

/**
 * A message from Scaleway Topics and Events (SNS compatible) delivered to an
 * HTTPS subscription. Field names are the wire format.
 */
export interface SnsMessage {
  Type: 'Notification' | 'SubscriptionConfirmation' | 'UnsubscribeConfirmation';
  MessageId: string;
  TopicArn: string;
  Message: string;
  Timestamp: string;
  SignatureVersion: string;
  Signature: string;
  SigningCertURL: string;
  Subject?: string;
  SubscribeURL?: string;
  Token?: string;
}

const MESSAGE_TYPES: ReadonlySet<string> = new Set([
  'Notification',
  'SubscriptionConfirmation',
  'UnsubscribeConfirmation',
]);

const REQUIRED_FIELDS = [
  'Type',
  'MessageId',
  'TopicArn',
  'Message',
  'Timestamp',
  'SignatureVersion',
  'Signature',
  'SigningCertURL',
] as const;

export function parseSnsMessage(raw: unknown): SnsMessage | null {
  let value = raw;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  for (const field of REQUIRED_FIELDS) {
    if (typeof record[field] !== 'string') return null;
  }
  if (!MESSAGE_TYPES.has(record.Type as string)) return null;
  return record as unknown as SnsMessage;
}

/**
 * An https URL on exactly one of the given hosts: stops a forged message from
 * steering our fetch to another host (or a port or credentials on a good one).
 */
export function isUrlOnHosts(value: string, hosts: readonly string[]): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return (
    url.protocol === 'https:' &&
    url.port === '' &&
    url.username === '' &&
    url.password === '' &&
    hosts.includes(url.hostname)
  );
}

const SIGNED_FIELDS: Record<SnsMessage['Type'], readonly string[]> = {
  Notification: [
    'Message',
    'MessageId',
    'Subject',
    'Timestamp',
    'TopicArn',
    'Type',
  ],
  SubscriptionConfirmation: [
    'Message',
    'MessageId',
    'SubscribeURL',
    'Timestamp',
    'Token',
    'TopicArn',
    'Type',
  ],
  UnsubscribeConfirmation: [
    'Message',
    'MessageId',
    'SubscribeURL',
    'Timestamp',
    'Token',
    'TopicArn',
    'Type',
  ],
};

/** The string the sender signed: `Name\nValue\n` per present field, in fixed order. */
export function buildSignedString(message: SnsMessage): string {
  const record = message as unknown as Record<string, string | undefined>;
  return SIGNED_FIELDS[message.Type]
    .filter((field) => record[field] !== undefined)
    .map((field) => `${field}\n${record[field]}\n`)
    .join('');
}

const PEM_CERTIFICATE =
  /-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g;

export function parseCertificates(pem: string): X509Certificate[] {
  return (pem.match(PEM_CERTIFICATE) ?? []).map(
    (certificate) => new X509Certificate(certificate),
  );
}

function isCurrentlyValid(certificate: X509Certificate, now: Date): boolean {
  return (
    new Date(certificate.validFrom) <= now &&
    now <= new Date(certificate.validTo)
  );
}

/** Whether `leaf` is valid now and signed by one of the trusted CA certificates. */
export function isIssuedByTrustedCa(
  leaf: X509Certificate,
  trustedCas: X509Certificate[],
  now: Date = new Date(),
): boolean {
  if (!isCurrentlyValid(leaf, now)) return false;
  return trustedCas.some(
    (ca) =>
      isCurrentlyValid(ca, now) &&
      leaf.checkIssued(ca) &&
      leaf.verify(ca.publicKey as KeyObject),
  );
}

export function verifySnsSignature(
  message: SnsMessage,
  publicKey: KeyObject,
): boolean {
  // Version 1 is SHA1, version 2 SHA256 (the SNS convention).
  const algorithm =
    message.SignatureVersion === '1'
      ? 'RSA-SHA1'
      : message.SignatureVersion === '2'
        ? 'RSA-SHA256'
        : null;
  if (!algorithm) return false;
  try {
    const verifier = createVerify(algorithm);
    verifier.update(buildSignedString(message), 'utf8');
    return verifier.verify(publicKey, message.Signature, 'base64');
  } catch {
    return false;
  }
}
