import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { EmailWebhookService } from './email-webhook.service';

export const EMAIL_WEBHOOK_PATH = 'webhooks/scaleway-tem';

/**
 * Anonymous by necessity: Scaleway calls it. Trust comes from the SNS message
 * signature checked in `EmailWebhookService`, never from the caller.
 */
@AllowAnonymous()
@Controller(EMAIL_WEBHOOK_PATH)
export class EmailWebhookController {
  constructor(private readonly webhook: EmailWebhookService) {}

  @Post()
  @HttpCode(200)
  async receive(@Body() body: unknown): Promise<void> {
    await this.webhook.handle(body);
  }
}
