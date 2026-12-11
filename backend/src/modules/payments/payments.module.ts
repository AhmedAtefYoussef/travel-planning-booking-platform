import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PAYMENT_INTENTS, REFUNDS_SERVICE } from '../../common/contracts';
import { FlightsModule } from '../flights';
import { HotelsModule } from '../hotels';
import { HttpStripeGateway } from './http-stripe-gateway';
import { PaymentsJobsService } from './payments-jobs.service';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { RefundsController } from './refunds.controller';
import { RefundsServiceImpl } from './refunds.service';
import { Payment, PaymentSchema } from './schemas/payment.schema';
import { Refund, RefundSchema } from './schemas/refund.schema';
import { StripeEvent, StripeEventSchema } from './schemas/stripe-event.schema';
import { STRIPE_GATEWAY } from './stripe-gateway';
import { StripeKeyCheckService } from './stripe-key-check.service';

/**
 * Payments, refunds and Stripe webhook bookkeeping (PAY-01..PAY-04, ADR-0003). Bookings are reached only
 * through the FLIGHT_PAYABLE_BOOKING and HOTEL_PAYABLE_BOOKING contracts (provided by the global
 * bookings module); Stripe only through STRIPE_GATEWAY, which e2e tests replace with a fake.
 *
 * Provides PAYMENT_INTENTS (cancel a released hold's PaymentIntent: FLT-06, ACC-15). Provider status (ACC-15)
 * comes from AIRLINE_STATUS / HOTEL_STATUS, exported by the flights and hotels modules.
 *
 * Global so bookings can inject REFUNDS_SERVICE (PAY-03 refund block; FLT-26, HTL-21, FLT-06) without
 * importing this module, which would be a module cycle. There is no provider cycle: RefundsServiceImpl
 * needs no booking contract, so bookings -> RefundsServiceImpl and
 * PaymentsService -> {bookings, RefundsServiceImpl} resolve in one direction.
 */
@Global()
@Module({
  imports: [
    FlightsModule,
    HotelsModule,
    MongooseModule.forFeature([
      { name: Payment.name, schema: PaymentSchema },
      { name: Refund.name, schema: RefundSchema },
      { name: StripeEvent.name, schema: StripeEventSchema },
    ]),
  ],
  controllers: [PaymentsController, RefundsController],
  providers: [
    PaymentsService,
    { provide: PAYMENT_INTENTS, useExisting: PaymentsService },
    RefundsServiceImpl,
    { provide: REFUNDS_SERVICE, useExisting: RefundsServiceImpl },
    PaymentsJobsService,
    StripeKeyCheckService,
    HttpStripeGateway,
    { provide: STRIPE_GATEWAY, useExisting: HttpStripeGateway },
  ],
  exports: [
    PaymentsService,
    RefundsServiceImpl,
    REFUNDS_SERVICE,
    PAYMENT_INTENTS,
  ],
})
export class PaymentsModule {}
