import { beforeAll, describe, expect, it, mock, spyOn } from 'bun:test';
import { execFileSync } from 'node:child_process';
import {
  createPrivateKey,
  createSign,
  type KeyObject,
  X509Certificate,
} from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailDeliveryStatus } from '../outbox/email-outbox.enums';
import type { EmailOutboxService } from '../outbox/email-outbox.service';
import { EmailWebhookService, TEM_EVENT_STATUS } from './email-webhook.service';
import {
  buildSignedString,
  isIssuedByTrustedCa,
  isUrlOnHosts,
  parseCertificates,
  parseSnsMessage,
  type SnsMessage,
  verifySnsSignature,
} from './sns-message';

const TOPIC = 'arn:scw:sns:fr-par:project-1:tem-events';
const CERT_URL = 'https://sns.mnq.fr-par.scaleway.com/cert.pem';
const TRUST_URL =
  'https://messaging.s3.fr-par.scw.cloud/fr-par/sns/sns-trust-chain.pem';

let caPem: string;
let otherCaPem: string;
let leafPem: string;
let leafKey: KeyObject;

function openssl(cwd: string, ...args: string[]) {
  execFileSync('openssl', args, { cwd, stdio: 'pipe' });
}

beforeAll(() => {
  const dir = mkdtempSync(join(tmpdir(), 'sns-test-'));
  try {
    for (const name of ['ca', 'other']) {
      openssl(
        dir,
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-keyout',
        `${name}.key`,
        '-out',
        `${name}.pem`,
        '-days',
        '30',
        '-subj',
        `/CN=${name}`,
      );
    }
    openssl(
      dir,
      'req',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-keyout',
      'leaf.key',
      '-out',
      'leaf.csr',
      '-subj',
      '/CN=sns',
    );
    openssl(
      dir,
      'x509',
      '-req',
      '-in',
      'leaf.csr',
      '-CA',
      'ca.pem',
      '-CAkey',
      'ca.key',
      '-CAcreateserial',
      '-out',
      'leaf.pem',
      '-days',
      '30',
    );
    caPem = readFileSync(join(dir, 'ca.pem'), 'utf8');
    otherCaPem = readFileSync(join(dir, 'other.pem'), 'utf8');
    leafPem = readFileSync(join(dir, 'leaf.pem'), 'utf8');
    leafKey = createPrivateKey(readFileSync(join(dir, 'leaf.key'), 'utf8'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

function signed(
  fields: Partial<SnsMessage> & { Message: string },
  version: '1' | '2' = '2',
): SnsMessage {
  const message = {
    Type: 'Notification',
    MessageId: 'm-1',
    TopicArn: TOPIC,
    Timestamp: '2026-12-16T08:00:00.000Z',
    SignatureVersion: version,
    SigningCertURL: CERT_URL,
    Signature: '',
    ...fields,
  } as SnsMessage;
  const signer = createSign(version === '1' ? 'RSA-SHA1' : 'RSA-SHA256');
  signer.update(buildSignedString(message), 'utf8');
  message.Signature = signer.sign(leafKey, 'base64');
  return message;
}

describe('sns-message', () => {
  it('verifies a signature for both versions and rejects tampering', () => {
    const publicKey = new X509Certificate(leafPem).publicKey;
    for (const version of ['1', '2'] as const) {
      const message = signed({ Message: '{}' }, version);
      expect(verifySnsSignature(message, publicKey)).toBe(true);
      expect(
        verifySnsSignature({ ...message, Message: '{"x":1}' }, publicKey),
      ).toBe(false);
    }
    expect(
      verifySnsSignature(
        { ...signed({ Message: '{}' }), SignatureVersion: '3' },
        publicKey,
      ),
    ).toBe(false);
  });

  it('only trusts certificates issued by the given CA', () => {
    const leaf = new X509Certificate(leafPem);
    expect(isIssuedByTrustedCa(leaf, parseCertificates(caPem))).toBe(true);
    expect(isIssuedByTrustedCa(leaf, parseCertificates(otherCaPem))).toBe(
      false,
    );
    expect(
      isIssuedByTrustedCa(
        leaf,
        parseCertificates(caPem),
        new Date('2100-01-01'),
      ),
    ).toBe(false);
  });

  it('accepts only https URLs on the exact hosts', () => {
    const hosts = [
      'sns.mnq.fr-par.scaleway.com',
      'messaging.s3.fr-par.scw.cloud',
    ];
    expect(isUrlOnHosts(CERT_URL, hosts)).toBe(true);
    expect(isUrlOnHosts(TRUST_URL, hosts)).toBe(true);
    for (const url of [
      'http://sns.mnq.fr-par.scaleway.com/x',
      'https://evil.example.com/x',
      'https://attacker-bucket.s3.fr-par.scw.cloud/x',
      'https://other.scaleway.com/x',
      'https://scaleway.com.evil.io/x',
      'https://user@sns.mnq.fr-par.scaleway.com/x',
      'https://sns.mnq.fr-par.scaleway.com:8443/x',
      'not a url',
    ]) {
      expect(isUrlOnHosts(url, hosts)).toBe(false);
    }
  });

  it('parses only well-formed messages', () => {
    expect(parseSnsMessage('nope')).toBeNull();
    expect(parseSnsMessage({ Type: 'Notification' })).toBeNull();
    expect(
      parseSnsMessage(JSON.stringify(signed({ Message: '{}' })))?.Type,
    ).toBe('Notification');
  });
});

describe('EmailWebhookService', () => {
  const EMAIL_ID = '0b0f6f6e-7c53-4f0e-9a3c-2f2f2f2f2f2f';

  function setup(options: { outcome?: string; topic?: string | null } = {}) {
    const applyProviderStatus = mock(async () => options.outcome ?? 'applied');
    const fetchMock = mock(async (url: string | URL | Request) => {
      const target = String(url);
      if (target === CERT_URL) return new Response(leafPem);
      if (target === TRUST_URL) return new Response(caPem);
      return new Response('ok');
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const config = new ConfigService({
      TEM_WEBHOOK_TOPIC_ARN: options.topic === null ? undefined : TOPIC,
      TEM_REGION: 'fr-par',
    });
    const service = new EmailWebhookService(config, {
      applyProviderStatus,
    } as unknown as EmailOutboxService);
    return { service, applyProviderStatus, fetchMock };
  }

  const event = (type: string, extra: Record<string, unknown> = {}) =>
    JSON.stringify({
      type,
      created_at: '2026-12-16T08:00:01Z',
      email_id: 'scw-1',
      email_headers: [{ key: 'X-Caluno-Email-Id', value: EMAIL_ID }],
      ...extra,
    });

  it('maps exactly the six stored event types', () => {
    expect(TEM_EVENT_STATUS).toEqual({
      email_blocklisted: EmailDeliveryStatus.BLOCKLISTED,
      email_deferred: EmailDeliveryStatus.DEFERRED,
      email_delivered: EmailDeliveryStatus.DELIVERED,
      email_dropped: EmailDeliveryStatus.DROPPED,
      email_mailbox_not_found: EmailDeliveryStatus.MAILBOX_NOT_FOUND,
      email_spam: EmailDeliveryStatus.SPAM,
    });
  });

  it('stores a delivered event', async () => {
    const { service, applyProviderStatus } = setup();
    await service.handle(signed({ Message: event('email_delivered') }));
    expect(applyProviderStatus).toHaveBeenCalledWith({
      emailId: EMAIL_ID,
      providerMessageId: 'scw-1',
      status: EmailDeliveryStatus.DELIVERED,
      occurredAt: new Date('2026-12-16T08:00:01Z'),
    });
  });

  it('accepts the raw text body', async () => {
    const { service, applyProviderStatus } = setup();
    await service.handle(
      JSON.stringify(signed({ Message: event('email_spam') })),
    );
    expect(applyProviderStatus).toHaveBeenCalledTimes(1);
  });

  it('logs bounces as errors and spam as a warning, only when stored', async () => {
    const { service } = setup();
    const error = spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    const warn = spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    try {
      for (const type of [
        'email_blocklisted',
        'email_dropped',
        'email_mailbox_not_found',
      ]) {
        await service.handle(signed({ Message: event(type) }));
      }
      await service.handle(signed({ Message: event('email_spam') }));
      await service.handle(signed({ Message: event('email_delivered') }));
      await service.handle(signed({ Message: event('email_deferred') }));
      expect(error).toHaveBeenCalledTimes(3);
      expect(warn).toHaveBeenCalledTimes(1);

      error.mockClear();
      warn.mockClear();
      const stale = setup({ outcome: 'stale' });
      await stale.service.handle(signed({ Message: event('email_dropped') }));
      await stale.service.handle(signed({ Message: event('email_spam') }));
      expect(error).not.toHaveBeenCalled();
      expect(warn).not.toHaveBeenCalled();
    } finally {
      error.mockRestore();
      warn.mockRestore();
    }
  });

  it('ignores other event types', async () => {
    const { service, applyProviderStatus } = setup();
    for (const type of ['email_queued', 'blocklist_created', 'unknown_type']) {
      await service.handle(signed({ Message: event(type) }));
    }
    expect(applyProviderStatus).not.toHaveBeenCalled();
  });

  it('rejects a forged signature, a foreign topic and a foreign CA', async () => {
    const { service, applyProviderStatus } = setup();
    const message = signed({ Message: event('email_delivered') });
    await expect(
      service.handle({ ...message, Message: event('email_spam') }),
    ).rejects.toThrow('Invalid signature');
    await expect(
      service.handle(
        signed({ Message: event('email_delivered'), TopicArn: 'arn:other' }),
      ),
    ).rejects.toThrow('Unexpected topic');
    expect(applyProviderStatus).not.toHaveBeenCalled();

    const foreign = setup();
    globalThis.fetch = mock(
      async (url: string | URL | Request) =>
        new Response(String(url) === TRUST_URL ? otherCaPem : leafPem),
    ) as unknown as typeof fetch;
    await expect(foreign.service.handle(message)).rejects.toThrow(
      'Verification unavailable',
    );
    expect(foreign.applyProviderStatus).not.toHaveBeenCalled();
  });

  it('refuses a signing certificate URL off Scaleway without fetching it', async () => {
    const { service, fetchMock } = setup();
    await expect(
      service.handle(
        signed({
          Message: event('email_delivered'),
          SigningCertURL: 'https://evil.example.com/c.pem',
        }),
      ),
    ).rejects.toThrow('Invalid signature');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('never follows redirects when fetching', async () => {
    const { service, fetchMock } = setup();
    await service.handle(signed({ Message: event('email_delivered') }));
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(calls.length).toBeGreaterThan(0);
    for (const [, init] of calls) expect(init.redirect).toBe('error');
  });

  it('does not refetch a certificate that just failed', async () => {
    const { service, fetchMock } = setup();
    globalThis.fetch = fetchMock.mockImplementation(
      async () => new Response('nope', { status: 404 }),
    ) as unknown as typeof fetch;
    const message = signed({ Message: event('email_delivered') });
    await expect(service.handle(message)).rejects.toThrow(
      'Verification unavailable',
    );
    const callsAfterFirst = fetchMock.mock.calls.length;
    await expect(service.handle(message)).rejects.toThrow(
      'Verification unavailable',
    );
    expect(fetchMock.mock.calls.length).toBe(callsAfterFirst);
  });

  it('rejects an oversized certificate response', async () => {
    const { service } = setup();
    globalThis.fetch = (async (url: string | URL | Request) =>
      new Response(
        String(url) === CERT_URL ? 'x'.repeat(70 * 1024) : caPem,
      )) as unknown as typeof fetch;
    await expect(
      service.handle(signed({ Message: event('email_delivered') })),
    ).rejects.toThrow('Verification unavailable');
  });

  it('accepts a DER encoded signing certificate', async () => {
    const { service, applyProviderStatus } = setup();
    const der = new X509Certificate(leafPem).raw;
    const fetchPem = globalThis.fetch;
    globalThis.fetch = (async (
      url: string | URL | Request,
      init?: RequestInit,
    ) =>
      String(url) === CERT_URL
        ? new Response(new Uint8Array(der))
        : fetchPem(url, init)) as unknown as typeof fetch;
    await service.handle(signed({ Message: event('email_delivered') }));
    expect(applyProviderStatus).toHaveBeenCalledTimes(1);
  });

  it('asks for redelivery while the email is not yet marked sent', async () => {
    const { service } = setup({ outcome: 'not_yet_sent' });
    await expect(
      service.handle(signed({ Message: event('email_delivered') })),
    ).rejects.toThrow('not settled');
  });

  it('confirms a subscription only for a Scaleway SubscribeURL', async () => {
    const { service, fetchMock } = setup();
    const url =
      'https://sns.mnq.fr-par.scaleway.com/?Action=ConfirmSubscription&Token=t';
    await service.handle(
      signed({
        Type: 'SubscriptionConfirmation',
        Message: 'confirm',
        SubscribeURL: url,
        Token: 't',
      }),
    );
    expect(fetchMock).toHaveBeenCalledWith(url, expect.anything());

    await expect(
      service.handle(
        signed({
          Type: 'SubscriptionConfirmation',
          Message: 'confirm',
          SubscribeURL: 'https://evil.example.com/',
          Token: 't',
        }),
      ),
    ).rejects.toThrow('Invalid SubscribeURL');
  });

  it('is disabled without a topic', async () => {
    const { service } = setup({ topic: null });
    await expect(service.handle({})).rejects.toThrow();
  });
});
