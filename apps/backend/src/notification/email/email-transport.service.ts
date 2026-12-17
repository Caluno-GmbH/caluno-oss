import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { maskEmail } from '../../utils';

export interface EmailAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
  cid?: string;
}

export interface EmailSendOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
  attachments?: EmailAttachment[];
  userId?: string;
  emailId?: string;
}

export type EmailSendResult =
  | { ok: true; providerMessageId: string | null }
  | { ok: false; retryable: boolean; error: Error };

const DEFAULT_FROM_EMAIL = 'noreply@caluno.org';

interface ScalewayConfig {
  secretKey: string;
  projectId: string;
  region: string;
  fromEmail: string;
  fromName?: string;
}

interface SmtpConfig {
  host: string;
  port: number;
  authenticated: boolean;
  fromEmail: string;
  fromName?: string;
}

const SEND_TIMEOUT_MS = 20_000;

export type SmtpSecurity = 'TLS' | 'STARTTLS' | 'NONE';

const DEFAULT_SMTP_PORTS: Record<SmtpSecurity, number> = {
  TLS: 465,
  STARTTLS: 587,
  NONE: 25,
};

/**
 * Works out the SMTP connection security and port from optional settings.
 * Security defaults to STARTTLS when credentials are set (a real provider),
 * to TLS when only port 465 is given, and to NONE without credentials (local
 * Mailpit). The port defaults to the standard one for the security mode.
 */
export function resolveSmtpSecurity(input: {
  security?: string;
  port?: string;
  authenticated: boolean;
}): { security: SmtpSecurity; port: number } {
  const port = input.port ? Number.parseInt(input.port, 10) : undefined;
  if (port !== undefined && !(port > 0 && port <= 65535)) {
    throw new Error(`Invalid SMTP_PORT "${input.port}"`);
  }

  let security: SmtpSecurity;
  const requested = input.security?.trim().toUpperCase();
  if (requested) {
    if (
      requested !== 'TLS' &&
      requested !== 'STARTTLS' &&
      requested !== 'NONE'
    ) {
      throw new Error(
        `Invalid SMTP_SECURITY "${input.security}": use TLS, STARTTLS or NONE`,
      );
    }
    security = requested;
  } else if (!input.authenticated) {
    security = 'NONE';
  } else {
    security = port === 465 ? 'TLS' : 'STARTTLS';
  }

  return { security, port: port ?? DEFAULT_SMTP_PORTS[security] };
}

function summarize(text: string, maxLength = 300): string {
  const collapsed = text.replace(/\s+/g, ' ').trim();
  return collapsed.length > maxLength
    ? `${collapsed.slice(0, maxLength)}…`
    : collapsed;
}

@Injectable()
export class EmailTransportService {
  private readonly logger = new Logger(EmailTransportService.name);
  private readonly scaleway: ScalewayConfig | null = null;
  private readonly smtp: SmtpConfig | null = null;
  private readonly transporter: nodemailer.Transporter | null = null;
  // Logged bodies contain OTPs and reset links, so they are opt-in and never
  // logged in production or staging.
  private readonly logEmailContent =
    process.env.EMAIL_LOG_CONTENT === '1' &&
    process.env.NODE_ENV !== 'production' &&
    process.env.NODE_ENV !== 'staging';

  constructor(private readonly configService: ConfigService) {
    const secretKey = this.configService.get<string>('TEM_SECRET_KEY');
    const fromEmail =
      this.configService.get<string>('EMAIL_FROM_ADDRESS') ||
      DEFAULT_FROM_EMAIL;

    if (secretKey) {
      this.scaleway = {
        secretKey,
        projectId: this.configService.getOrThrow<string>('PROJECT_ID'),
        region: this.configService.getOrThrow<string>('TEM_REGION'),
        fromEmail,
        fromName: 'Caluno',
      };
    } else {
      const smtpHost = this.configService.get<string>('SMTP_HOST');

      if (smtpHost) {
        const smtpUser = this.configService.get<string>('SMTP_USER');
        const smtpPassword = this.configService.get<string>('SMTP_PASSWORD');
        const authenticated = Boolean(smtpUser && smtpPassword);
        const { security, port } = resolveSmtpSecurity({
          security: this.configService.get<string>('SMTP_SECURITY'),
          port: this.configService.get<string>('SMTP_PORT'),
          authenticated,
        });
        if (security === 'NONE' && authenticated) {
          this.logger.warn(
            'SMTP_SECURITY=NONE with credentials: they are sent in cleartext',
          );
        }
        this.smtp = {
          host: smtpHost,
          port,
          authenticated,
          fromEmail,
          fromName: 'Caluno',
        };
        this.transporter = nodemailer.createTransport({
          host: smtpHost,
          port,
          // TLS: encrypted from the first byte. STARTTLS: plaintext greeting,
          // then a mandatory upgrade (never silently downgraded). NONE:
          // plaintext only (local Mailpit).
          secure: security === 'TLS',
          requireTLS: security === 'STARTTLS',
          ignoreTLS: security === 'NONE',
          ...(authenticated
            ? { auth: { user: smtpUser, pass: smtpPassword } }
            : {}),
          connectionTimeout: SEND_TIMEOUT_MS,
          greetingTimeout: SEND_TIMEOUT_MS,
          socketTimeout: SEND_TIMEOUT_MS,
        });
      }
    }
  }

  async sendOnce(email: EmailSendOptions): Promise<EmailSendResult> {
    const maskedTo = maskEmail(email.to);

    if (this.transporter && this.smtp) {
      try {
        const sendInfo = await this.transporter.sendMail({
          from: `"${this.smtp.fromName}" <${this.smtp.fromEmail}>`,
          to: email.to,
          subject: email.subject,
          html: email.html,
          text: email.text ?? this.htmlToText(email.html),
          headers: email.emailId
            ? { 'X-Caluno-Email-Id': email.emailId }
            : undefined,
          attachments: email.attachments?.map((attachment) => ({
            ...attachment,
            contentDisposition: attachment.cid ? 'inline' : 'attachment',
          })),
        });
        this.logger.debug(`Email sent to ${maskedTo} via SMTP`);
        return {
          ok: true,
          providerMessageId: sendInfo.messageId ?? null,
        };
      } catch (sendError) {
        const errorMessage =
          sendError instanceof Error ? sendError.message : String(sendError);
        const responseCode = (sendError as { responseCode?: number } | null)
          ?.responseCode;
        // SMTP 4xx replies are transient and 5xx are permanent (the reverse of
        // HTTP). Network errors have no code and are worth retrying.
        const retryable =
          responseCode === undefined ||
          responseCode === 429 ||
          (responseCode >= 400 && responseCode < 500);
        return {
          ok: false,
          retryable,
          error: new Error(
            `Failed to send email to ${email.userId}:${maskedTo} via SMTP: ${summarize(errorMessage)}`,
            { cause: sendError },
          ),
        };
      }
    }

    if (!this.scaleway) {
      const attachmentNote = email.attachments?.length
        ? ` attachments=${email.attachments.map((a) => a.filename).join(',')}`
        : '';
      this.logger.log(
        `[Email:LOG] to=${maskedTo} subject="${email.subject}"${attachmentNote}${
          this.logEmailContent
            ? `\n${email.html}`
            : ' (content omitted; set EMAIL_LOG_CONTENT=1 outside production to log)'
        }`,
      );
      return { ok: true, providerMessageId: null };
    }

    return this.sendViaScaleway(this.scaleway, email, maskedTo);
  }

  private async sendViaScaleway(
    scalewayConfig: ScalewayConfig,
    email: EmailSendOptions,
    maskedTo: string,
  ): Promise<EmailSendResult> {
    const url = `https://api.scaleway.com/transactional-email/v1alpha1/regions/${scalewayConfig.region}/emails`;

    const requestBody = JSON.stringify({
      from: {
        email: scalewayConfig.fromEmail,
        name: scalewayConfig.fromName,
      },
      to: [{ email: email.to }],
      subject: email.subject,
      html: email.html,
      text: email.text ?? this.htmlToText(email.html),
      project_id: scalewayConfig.projectId,
      additional_headers: email.emailId
        ? [{ key: 'X-Caluno-Email-Id', value: email.emailId }]
        : undefined,
      attachments: email.attachments?.map((attachment) => ({
        name: attachment.filename,
        // Scaleway checks the type against an allowlist of bare MIME types.
        type: attachment.contentType.split(';')[0].trim(),
        content: attachment.content.toString('base64'),
        ...(attachment.cid ? { content_id: attachment.cid } : {}),
      })),
    });

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Auth-Token': scalewayConfig.secretKey,
        },
        body: requestBody,
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });
    } catch (sendError) {
      const errorMessage =
        sendError instanceof Error ? sendError.message : String(sendError);
      return {
        ok: false,
        // A timeout is ambiguous (the provider may already have accepted it),
        // but retrying beats dropping the email. The X-Caluno-Email-Id header
        // lets duplicates be recognised later.
        retryable: true,
        error: new Error(
          `Failed to send email to ${email.userId}:${maskedTo}: ${summarize(errorMessage)}`,
          { cause: sendError },
        ),
      };
    }

    if (!response.ok) {
      const responseBody = await response.text().catch(() => '');
      return {
        ok: false,
        retryable: response.status === 429 || response.status >= 500,
        error: new Error(
          `Failed to send email to ${email.userId}:${maskedTo}: Scaleway responded ${response.status}${
            responseBody ? ` — ${summarize(responseBody)}` : ''
          }`,
        ),
      };
    }

    return {
      ok: true,
      providerMessageId: await this.readProviderMessageId(response),
    };
  }

  private async readProviderMessageId(
    response: Response,
  ): Promise<string | null> {
    try {
      const payload = (await response.json()) as {
        id?: string;
        emails?: { id?: string }[];
      } | null;
      return payload?.emails?.[0]?.id ?? payload?.id ?? null;
    } catch {
      return null;
    }
  }

  private htmlToText(html: string): string {
    let sanitized = html;
    let previous: string;

    do {
      previous = sanitized;
      sanitized = sanitized.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');
    } while (sanitized !== previous);

    return sanitized
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
}
