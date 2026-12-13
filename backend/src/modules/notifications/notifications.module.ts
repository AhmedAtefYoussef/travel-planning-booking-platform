import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { NOTIFICATIONS_SERVICE } from '../../common/contracts';
import { NotificationEmailsJob } from './notification-emails.job';
import { NotificationsController } from './notifications.controller';
import { InAppNotificationsService } from './notifications.service';
import {
  Notification,
  NotificationSchema,
} from './schemas/notification.schema';

/**
 * Global so bookings, payments, admin and flights can inject NOTIFICATIONS_SERVICE (GEN-01). With SMTP
 * on, NotificationEmailsJob also emails each notification (GEN-01-B).
 */
@Global()
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Notification.name, schema: NotificationSchema },
    ]),
  ],
  controllers: [NotificationsController],
  providers: [
    InAppNotificationsService,
    NotificationEmailsJob,
    { provide: NOTIFICATIONS_SERVICE, useExisting: InAppNotificationsService },
  ],
  exports: [NOTIFICATIONS_SERVICE],
})
export class NotificationsModule {}
