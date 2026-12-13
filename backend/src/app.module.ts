import { Module } from '@nestjs/common';
import { CommonModule } from './common/common.module';
import { AppConfigModule } from './config/config.module';
import { DatabaseModule } from './database/database.module';
import { AdminModule } from './modules/admin';
import { AuditModule } from './modules/audit';
import { AuthModule } from './modules/auth';
import { BlogModule } from './modules/blog';
import { BookingsModule } from './modules/bookings';
import { BudgetsModule } from './modules/budgets';
import { CurrencyModule } from './modules/currency';
import { DiagnosticsModule, diagnosticsEnabled } from './modules/diagnostics';
import { FavouritesModule } from './modules/favourites';
import { FlightsModule } from './modules/flights';
import { HealthModule } from './modules/health';
import { JobsModule } from './modules/jobs/jobs.module';
import { HotelsModule } from './modules/hotels';
import { ItinerariesModule } from './modules/itineraries';
import { MailModule } from './modules/mail';
import { ModerationModule } from './modules/moderation';
import { NotificationsModule } from './modules/notifications';
import { PaymentsModule } from './modules/payments';
import { ReferenceModule } from './modules/reference';
import { UploadsModule } from './modules/uploads';
import { UsersModule } from './modules/users';

/**
 * Root module. Feature modules (auth, flights, hotels, payments, itineraries, blog, admin, ...)
 * are registered here by their owners as they land; cross-cutting infrastructure lives in common/.
 */
@Module({
  imports: [
    AppConfigModule,
    DatabaseModule,
    CommonModule,
    HealthModule,
    JobsModule,
    UsersModule,
    AuthModule,
    AuditModule,
    MailModule,
    NotificationsModule,
    UploadsModule,
    BookingsModule,
    PaymentsModule,
    ReferenceModule,
    CurrencyModule,
    FlightsModule,
    HotelsModule,
    ItinerariesModule,
    AdminModule,
    BlogModule,
    BudgetsModule,
    ModerationModule,
    FavouritesModule,
    // Dev-only Swagger demos; evaluated after AppConfigModule has loaded .env into process.env.
    ...(diagnosticsEnabled(process.env.NODE_ENV) ? [DiagnosticsModule] : []),
  ],
})
export class AppModule {}
