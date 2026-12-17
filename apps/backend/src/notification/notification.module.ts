import {
  type MiddlewareConsumer,
  Module,
  type NestModule,
  RequestMethod,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { text } from 'express';
import { DatabaseModule } from '../database/database.module';
import { UserModule } from '../user/user.module';
import { CheckInQrService } from './email/check-in-qr.service';
import { EmailService } from './email/email.service';
import { EmailTransportService } from './email/email-transport.service';
import { EmailOutboxService } from './email/outbox/email-outbox.service';
import { EmailOutboxWorkerService } from './email/outbox/email-outbox.worker';
import {
  EMAIL_WEBHOOK_PATH,
  EmailWebhookController,
} from './email/webhook/email-webhook.controller';
import { EmailWebhookService } from './email/webhook/email-webhook.service';
import { DocumentListener } from './listeners/document.listener';
import { EventListener } from './listeners/event.listener';
import { MembershipListener } from './listeners/membership.listener';
import { OrganizationListener } from './listeners/organization.listener';
import { ShiftListener } from './listeners/shift.listener';
import { TermsListener } from './listeners/terms.listener';
import { NotificationService } from './notification.service';
import { TypedNotificationEmitter } from './typed-notification-emitter.service';

@Module({
  imports: [ConfigModule, DatabaseModule, UserModule],
  controllers: [EmailWebhookController],
  providers: [
    TypedNotificationEmitter,
    NotificationService,
    EmailTransportService,
    EmailOutboxService,
    EmailOutboxWorkerService,
    EmailWebhookService,
    EmailService,
    CheckInQrService,
    OrganizationListener,
    MembershipListener,
    ShiftListener,
    EventListener,
    DocumentListener,
    TermsListener,
  ],
  exports: [NotificationService, EmailService, EmailOutboxService],
})
export class NotificationModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // SNS posts its JSON as text/plain, which the JSON parser skips.
    consumer
      .apply(text({ type: () => true, limit: '256kb' }))
      .forRoutes({ path: EMAIL_WEBHOOK_PATH, method: RequestMethod.POST });
  }
}
