import type { ConfigService } from '@nestjs/config';
import {
  EmailTransportService,
  resolveSmtpSecurity,
} from './email-transport.service';

function smtpTransport(env: Record<string, string>) {
  const config = {
    get: (key: string) =>
      ({ SMTP_HOST: 'localhost', SMTP_PORT: '1025', ...env })[key],
  } as unknown as ConfigService;
  const service = new EmailTransportService(config);
  const sendMail = jest.fn().mockResolvedValue({ messageId: 'm-1' });
  (service as unknown as { transporter: unknown }).transporter = { sendMail };
  return { service, sendMail };
}

const email = { to: 'jane@example.com', subject: 'Hi', html: '<p>Hi</p>' };

describe('EmailTransportService sender address', () => {
  it('sends from noreply@caluno.org by default', async () => {
    const { service, sendMail } = smtpTransport({});
    await service.sendOnce(email);
    expect(sendMail.mock.calls[0][0].from).toBe(
      '"Caluno" <noreply@caluno.org>',
    );
  });

  it('sends from EMAIL_FROM_ADDRESS when set', async () => {
    const { service, sendMail } = smtpTransport({
      EMAIL_FROM_ADDRESS: 'mail@example.org',
    });
    await service.sendOnce(email);
    expect(sendMail.mock.calls[0][0].from).toBe('"Caluno" <mail@example.org>');
  });
});

describe('resolveSmtpSecurity', () => {
  it('defaults to NONE on port 25 without credentials', () => {
    expect(resolveSmtpSecurity({ authenticated: false })).toEqual({
      security: 'NONE',
      port: 25,
    });
  });

  it('keeps an explicit port without credentials (Mailpit)', () => {
    expect(resolveSmtpSecurity({ port: '1025', authenticated: false })).toEqual(
      { security: 'NONE', port: 1025 },
    );
  });

  it('defaults to STARTTLS on 587 with credentials', () => {
    expect(resolveSmtpSecurity({ authenticated: true })).toEqual({
      security: 'STARTTLS',
      port: 587,
    });
  });

  it('infers TLS from port 465 with credentials', () => {
    expect(resolveSmtpSecurity({ port: '465', authenticated: true })).toEqual({
      security: 'TLS',
      port: 465,
    });
  });

  it('defaults the port from an explicit security mode', () => {
    expect(
      resolveSmtpSecurity({ security: 'tls', authenticated: true }),
    ).toEqual({ security: 'TLS', port: 465 });
  });

  it('honours explicit security on a custom port', () => {
    expect(
      resolveSmtpSecurity({
        security: 'TLS',
        port: '2465',
        authenticated: true,
      }),
    ).toEqual({ security: 'TLS', port: 2465 });
  });

  it('rejects unknown values', () => {
    expect(() =>
      resolveSmtpSecurity({ security: 'SSL', authenticated: true }),
    ).toThrow('SMTP_SECURITY');
    expect(() =>
      resolveSmtpSecurity({ port: 'abc', authenticated: true }),
    ).toThrow('SMTP_PORT');
  });
});

describe('EmailTransportService SMTP transport selection', () => {
  function create(env: Record<string, string>) {
    const config = {
      get: (key: string) => env[key],
      getOrThrow: (key: string) => env[key],
    } as unknown as ConfigService;
    return new EmailTransportService(config);
  }

  const smtpOptions = (service: EmailTransportService) =>
    (
      service as unknown as {
        transporter: { options: Record<string, unknown> } | null;
      }
    ).transporter?.options;

  const provider = {
    SMTP_HOST: 'smtp.provider.eu',
    SMTP_USER: 'user',
    SMTP_PASSWORD: 'secret',
  };

  it('is plaintext without credentials', () => {
    const options = smtpOptions(
      create({ SMTP_HOST: 'localhost', SMTP_PORT: '1025' }),
    );
    expect(options?.ignoreTLS).toBe(true);
    expect(options?.auth).toBeUndefined();
  });

  it('uses authenticated STARTTLS on 587 by default', () => {
    const options = smtpOptions(create(provider));
    expect(options?.port).toBe(587);
    expect(options?.auth).toEqual({ user: 'user', pass: 'secret' });
    expect(options?.requireTLS).toBe(true);
    expect(options?.secure).toBe(false);
    expect(options?.ignoreTLS).toBe(false);
  });

  it('uses implicit TLS with SMTP_SECURITY=TLS', () => {
    const options = smtpOptions(create({ ...provider, SMTP_SECURITY: 'TLS' }));
    expect(options?.port).toBe(465);
    expect(options?.secure).toBe(true);
    expect(options?.requireTLS).toBe(false);
  });

  it('prefers Scaleway TEM when TEM_SECRET_KEY is set', () => {
    const service = create({
      ...provider,
      TEM_SECRET_KEY: 'k',
      PROJECT_ID: 'p',
      TEM_REGION: 'fr-par',
    });
    expect(smtpOptions(service)).toBeUndefined();
  });

  it('sets the X-Caluno-Email-Id header when an emailId is given', async () => {
    const { service, sendMail } = smtpTransport({});
    await service.sendOnce({ ...email, emailId: 'e-1' });
    expect(sendMail.mock.calls[0][0].headers).toEqual({
      'X-Caluno-Email-Id': 'e-1',
    });
  });
});
