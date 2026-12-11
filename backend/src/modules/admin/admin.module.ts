import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FlightsModule } from '../flights';
import { HotelsModule } from '../hotels';
import { Payment, PaymentSchema } from '../payments';
import { AdminAnalyticsController } from './admin-analytics.controller';
import { AdminAnalyticsService } from './admin-analytics.service';
import { AccountSuspensionsController } from './account-suspensions.controller';
import { AccountSuspensionsService } from './account-suspensions.service';
import { ProviderActivationController } from './provider-activation.controller';
import { ProviderActivationService } from './provider-activation.service';
import { ProviderDirectoryService } from './provider-directory.service';

/**
 * Admin actions on other modules' data (brief section 6.1): ACC-15 and ACC-16 suspensions and provider
 * deactivation now, BON-01 analytics (read-only, over payments); GEN-10 reports and moderation join later. It owns no collection and reaches the
 * other modules only through common/contracts tokens (and, for the read-only provider list, the Airline
 * and Hotel read models their index.ts exports): ACCOUNT_ADMIN (users, global), AIRLINE_STATUS
 * and HOTEL_STATUS (exported by the flights and hotels modules imported below), AUDIT_SERVICE and
 * NOTIFICATIONS_SERVICE (global).
 */
@Module({
  imports: [
    FlightsModule,
    HotelsModule,
    MongooseModule.forFeature([{ name: Payment.name, schema: PaymentSchema }]),
  ],
  controllers: [
    AccountSuspensionsController,
    ProviderActivationController,
    AdminAnalyticsController,
  ],
  providers: [
    AdminAnalyticsService,
    AccountSuspensionsService,
    ProviderActivationService,
    ProviderDirectoryService,
  ],
})
export class AdminModule {}
