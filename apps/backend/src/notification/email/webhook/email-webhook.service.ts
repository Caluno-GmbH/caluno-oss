import { X509Certificate } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailDeliveryStatus } from '../outbox/email-outbox.enums';
import {
  EmailOutboxService,
  type ProviderReportedStatus,
} from '../outbox/email-outbox.service';
import {
  isIssuedByTrustedCa,
  isUrlOnHosts,
  parseCertificates,
  parseSnsMessage,
  type SnsMessage,
  verifySnsSignature,
} from './sns-message';

/** Scaleway TEM event types we store; every other type is ignored. */
export const TEM_EVENT_STATUS: Readonly<
  Record<string, ProviderReportedStatus>
> = {
  email_blocklisted: EmailDeliveryStatus.BLOCKLISTED,
  email_deferred: EmailDeliveryStatus.DEFERRED,
  email_delivered: EmailDeliveryStatus.DELIVERED,
  email_dropped: EmailDeliveryStatus.DROPPED,
  email_mailbox_not_found: EmailDeliveryStatus.MAILBOX_NOT_FOUND,
  email_spam: EmailDeliveryStatus.SPAM,
};

const ERROR_STATUSES: ReadonlySet<ProviderReportedStatus> = new Set([
  EmailDeliveryStatus.BLOCKLISTED,
  EmailDeliveryStatus.DROPPED,
  EmailDeliveryStatus.MAILBOX_NOT_FOUND,
]);

export const EMAIL_ID_HEADER = 'x-caluno-email-id';

const FETCH_TIMEOUT_MS = 5_000;
const MAX_CERTIFICATE_BYTES = 64 * 1024;
const FAILURE_CACHE_MS = 60_000;
const FAILURE_CACHE_MAX_ENTRIES = 100;
const TRUST_CHAIN_HOST = 'messaging.s3.fr-par.scw.cloud';
const TRUST_CHAIN_URLS: Readonly<Record<string, string>> = {
  'fr-par':
    'https://messaging.s3.fr-par.scw.cloud/fr-par/sns/sns-trust-chain.pem',
  'nl-ams':
    'https://messaging.s3.fr-par.scw.cloud/nl-ams/sns/sns-trust-chain.pem',
};

interface TemEvent {
  type?: unknown;
  created_at?: unknown;
  email_id?: unknown;
  email_headers?: unknown;
}

/**
 * Receives Scaleway TEM delivery events. TEM publishes them to a Scaleway
 * Topics and Events topic, which POSTs signed messages to our HTTPS endpoint.
 * Nothing is trusted before the message signature checks out against the
 * Scaleway CA and the topic matches `TEM_WEBHOOK_TOPIC_ARN`.
 */
@Injectable()
export class EmailWebhookService {
  private readonly logger = new Logger(EmailWebhookService.name);
  private readonly certificateCache = new Map<string, X509Certificate>();
  private trustedCas: X509Certificate[] | null = null;
  // URLs that failed to load, so unsigned requests cannot make us refetch them.
  private readonly failedUrls = new Map<string, number>();
  private readonly inFlight = new Map<string, Promise<X509Certificate>>();

  constructor(
    private readonly config: ConfigService,
    private readonly outbox: EmailOutboxService,
  ) {}

  /** Hosts Scaleway serves its SNS endpoints and signing certificates from. */
  private get snsHosts(): string[] {
    const region = this.config.get<string>('TEM_REGION') ?? 'fr-par';
    return [`sns.mnq.${region}.scaleway.com`, TRUST_CHAIN_HOST];
  }

  async handle(rawBody: unknown): Promise<void> {
    const topicArn = this.config.get<string>('TEM_WEBHOOK_TOPIC_ARN');
    // Disabled unless configured, so it is invisible in OSS and local setups.
    if (!topicArn) throw new NotFoundException();

    const message = parseSnsMessage(rawBody);
    if (!message) throw new BadRequestException('Invalid message');
    if (message.TopicArn !== topicArn) {
      throw new ForbiddenException('Unexpected topic');
    }
    if (!(await this.isAuthentic(message))) {
      this.logger.warn(
        {
          event: 'email_webhook.signature_rejected',
          message_id: message.MessageId,
        },
        'Rejected webhook message with an invalid signature',
      );
      throw new ForbiddenException('Invalid signature');
    }

    switch (message.Type) {
      case 'SubscriptionConfirmation':
        await this.confirmSubscription(message);
        return;
      case 'Notification':
        await this.applyNotification(message);
        return;
      default:
        this.logger.warn(
          { event: 'email_webhook.unsubscribed', type: message.Type },
          'Topic subscription was cancelled',
        );
    }
  }

  private async applyNotification(message: SnsMessage): Promise<void> {
    let event: TemEvent;
    try {
      event = JSON.parse(message.Message) as TemEvent;
    } catch {
      throw new BadRequestException('Invalid event');
    }

    const status =
      typeof event.type === 'string' ? TEM_EVENT_STATUS[event.type] : undefined;
    if (!status) return;

    const occurredAt = new Date(
      typeof event.created_at === 'string' ? event.created_at : Number.NaN,
    );
    if (Number.isNaN(occurredAt.getTime())) {
      throw new BadRequestException('Invalid event time');
    }

    const outcome = await this.outbox.applyProviderStatus({
      emailId: readEmailIdHeader(event.email_headers),
      providerMessageId:
        typeof event.email_id === 'string' ? event.email_id : null,
      status,
      occurredAt,
    });

    if (outcome === 'applied') this.logProblemStatus(status, message, event);

    this.logger.log(
      {
        event: 'email_webhook.event_processed',
        message_id: message.MessageId,
        status,
        outcome,
      },
      'Email delivery event processed',
    );

    if (outcome === 'not_yet_sent') {
      // The event beat our own SENT write: have the topic deliver it again.
      throw new ServiceUnavailableException('Email is not settled yet');
    }
  }

  /** Bounces are errors worth alerting on; spam is a warning. Never logs the recipient. */
  private logProblemStatus(
    status: ProviderReportedStatus,
    message: SnsMessage,
    event: TemEvent,
  ): void {
    if (ERROR_STATUSES.has(status)) {
      const fields = this.createLogFields(status, message, event);
      this.logger.error(fields, `Email delivery failed: ${status}`);
    } else if (status === EmailDeliveryStatus.SPAM) {
      const fields = this.createLogFields(status, message, event);
      this.logger.warn(fields, 'Email was classified as spam');
    }
  }

  private createLogFields(
    status: EmailDeliveryStatus,
    message: SnsMessage,
    event: TemEvent,
  ) {
    return {
      event: 'email_webhook.email_delivery_problem',
      status,
      message_id: message.MessageId,
      email_id: readEmailIdHeader(event.email_headers),
      provider_message_id:
        typeof event.email_id === 'string' ? event.email_id : null,
    };
  }

  private async confirmSubscription(message: SnsMessage): Promise<void> {
    if (
      !message.SubscribeURL ||
      !isUrlOnHosts(message.SubscribeURL, this.snsHosts)
    ) {
      throw new BadRequestException('Invalid SubscribeURL');
    }
    const response = await fetch(message.SubscribeURL, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      redirect: 'error',
    });
    if (!response.ok) {
      throw new ServiceUnavailableException('Could not confirm subscription');
    }
    this.logger.log(
      { event: 'email_webhook.subscription_confirmed' },
      'Email webhook subscription confirmed',
    );
  }

  private async isAuthentic(message: SnsMessage): Promise<boolean> {
    if (!isUrlOnHosts(message.SigningCertURL, this.snsHosts)) {
      this.logger.warn(
        {
          event: 'email_webhook.cert_host_rejected',
          host: safeHostname(message.SigningCertURL),
        },
        'Rejected webhook message with an unexpected certificate host',
      );
      return false;
    }
    try {
      const certificate = await this.loadCertificate(message.SigningCertURL);
      return verifySnsSignature(message, certificate.publicKey);
    } catch (error) {
      this.logger.error(
        {
          event: 'email_webhook.verification_failed',
          err: error instanceof Error ? error.message : String(error),
        },
        'Could not verify webhook message',
      );
      throw new ServiceUnavailableException('Verification unavailable');
    }
  }

  /** Fetches and caches a signing certificate, which must chain to the Scaleway CA. */
  private loadCertificate(url: string): Promise<X509Certificate> {
    const cached = this.certificateCache.get(url);
    if (cached) return Promise.resolve(cached);
    if (this.hasRecentlyFailed(url)) {
      return Promise.reject(new Error(`Skipping ${url}: it failed recently`));
    }
    // One fetch per URL however many requests arrive meanwhile.
    let pending = this.inFlight.get(url);
    if (!pending) {
      pending = this.fetchCertificate(url).finally(() =>
        this.inFlight.delete(url),
      );
      this.inFlight.set(url, pending);
    }
    return pending;
  }

  private async fetchCertificate(url: string): Promise<X509Certificate> {
    try {
      const [body, trustedCas] = await Promise.all([
        this.fetchBytes(url, MAX_CERTIFICATE_BYTES),
        this.loadTrustedCas(),
      ]);
      // The certificate is served as a .crt file: PEM or DER, both parse.
      const certificate = new X509Certificate(body);
      if (!isIssuedByTrustedCa(certificate, trustedCas)) {
        throw new Error('Signing certificate is not issued by the Scaleway CA');
      }
      this.certificateCache.set(url, certificate);
      return certificate;
    } catch (error) {
      this.rememberFailure(url);
      throw error;
    }
  }

  private hasRecentlyFailed(url: string): boolean {
    const failedAt = this.failedUrls.get(url);
    if (failedAt === undefined) return false;
    if (Date.now() - failedAt < FAILURE_CACHE_MS) return true;
    this.failedUrls.delete(url);
    return false;
  }

  private rememberFailure(url: string): void {
    if (this.failedUrls.size >= FAILURE_CACHE_MAX_ENTRIES) {
      // Maps iterate in insertion order, so this drops the oldest failure.
      const oldest = this.failedUrls.keys().next().value;
      if (oldest !== undefined) this.failedUrls.delete(oldest);
    }
    this.failedUrls.set(url, Date.now());
  }

  private async loadTrustedCas(): Promise<X509Certificate[]> {
    if (this.trustedCas) return this.trustedCas;
    const region = this.config.get<string>('TEM_REGION') ?? 'fr-par';
    const url = TRUST_CHAIN_URLS[region];
    if (!url) throw new Error(`No Scaleway SNS trust chain for ${region}`);
    const cas = parseCertificates(
      (await this.fetchBytes(url, MAX_CERTIFICATE_BYTES)).toString('utf8'),
    );
    if (cas.length === 0) throw new Error('Empty Scaleway SNS trust chain');
    this.trustedCas = cas;
    return cas;
  }

  /** GET without following redirects, reading at most `maxBytes`. */
  private async fetchBytes(url: string, maxBytes: number): Promise<Buffer> {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      redirect: 'error',
    });
    if (!response.ok) throw new Error(`GET ${url} answered ${response.status}`);
    const reader = response.body?.getReader();
    if (!reader) return Buffer.alloc(0);
    const chunks: Uint8Array[] = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > maxBytes) {
        await reader.cancel();
        throw new Error(`GET ${url} is too large`);
      }
      chunks.push(value);
    }
    return Buffer.concat(chunks);
  }
}

function safeHostname(value: string): string | null {
  try {
    return new URL(value).hostname;
  } catch {
    return null;
  }
}

function readEmailIdHeader(headers: unknown): string | null {
  if (!Array.isArray(headers)) return null;
  for (const header of headers) {
    if (
      header &&
      typeof header === 'object' &&
      typeof (header as { key?: unknown }).key === 'string' &&
      (header as { key: string }).key.toLowerCase() === EMAIL_ID_HEADER &&
      typeof (header as { value?: unknown }).value === 'string'
    ) {
      return (header as { value: string }).value;
    }
  }
  return null;
}
