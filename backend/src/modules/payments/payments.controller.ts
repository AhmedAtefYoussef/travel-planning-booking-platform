import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  type RawBodyRequest,
} from '@nestjs/common';
import {
  ApiBody,
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser, Public, Roles } from '../../common/auth/auth.decorators';
import { Role, type AuthUser } from '../../common/auth/auth.types';
import { ErrorResponseDto } from '../../common/errors/error-response.dto';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { ApiErrorResponses } from '../../common/swagger/api-responses.decorator';
import {
  NoRateLimit,
  PaymentsRateLimit,
} from '../../common/security/rate-limit';
import { CreatePaymentDto, PaymentDto } from './dto/payment.dto';
import { PaymentsService } from './payments.service';

const HOW_TO_PAY =
  'In test mode, pay the returned PaymentIntent with Stripe Elements, or from the Stripe CLI: `stripe payment_intents confirm <paymentIntentId> --payment-method pm_card_visa` (pm_card_chargeDeclined to fail). Run `stripe listen --events payment_intent.succeeded,payment_intent.payment_failed,payment_intent.canceled,refund.created,refund.updated,refund.failed --forward-to localhost:3000/api/payments/webhook` (Stripe CLI 1.55+ needs --events) so the webhook confirms the booking.';

/** Payments (PAY-01, ADR-0003). */
@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post()
  @Roles(Role.User)
  @PaymentsRateLimit()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'PAY-01 Pay for a Pending Payment booking within its hold',
    description: `Creates a Stripe test-mode PaymentIntent for the booking's server-side total in the platform currency and returns its client secret and \`publishableKey\` (the Stripe publishable key to load Elements with: the single source of truth, from the same account as the secret key); card details never reach this API. Requires an unexpired hold and accepted policies (PAY-02: 409 POLICIES_NOT_ACCEPTED). Asking again while a payment is open returns that same payment (also 201). 409 PAYMENT_IN_PROGRESS when a concurrent request for the same booking is still creating its payment and it did not appear within about a second (try again; concurrent callers normally all get the same payment); 503 when Stripe is unavailable (try again); 503 PAYMENT_MISCONFIGURED when the configured publishable and secret keys belong to different Stripe accounts (fix the server configuration; see \`npm run stripe:check\`); 500 when Stripe refuses the request for good (logged for the team). The booking is NOT confirmed here: only the verified Stripe webhook confirms it. ${HOW_TO_PAY}`,
  })
  @ApiBody({
    type: CreatePaymentDto,
    examples: {
      flight: {
        summary: 'A held flight booking (after accept-policies)',
        value: { bookingType: 'FLIGHT', bookingId: '6af0eaaec77901aa9f228660' },
      },
    },
  })
  @ApiCreatedResponse({ type: PaymentDto })
  @ApiErrorResponses(400, 404, 409, 429, 503)
  @ApiResponse({
    status: 500,
    type: ErrorResponseDto,
    description:
      'Stripe refused the request for a reason a retry cannot fix (e.g. a revoked key); logged for the team',
  })
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreatePaymentDto,
  ): Promise<PaymentDto> {
    return this.payments.create(user, dto);
  }

  @Post('webhook')
  @Public()
  @NoRateLimit()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'PAY-01 Stripe webhook (signature-verified; confirms bookings)',
    description:
      'Called by Stripe, not by users. The Stripe-Signature header is verified against the raw body with STRIPE_WEBHOOK_SECRET (400 otherwise). payment_intent.succeeded confirms the booking in the same transaction that records the event, so a replay is ignored and a failure (500) is redelivered by Stripe; a payment captured after the hold expired is refunded in full. payment_intent.payment_failed records the error so the user can retry. PAY-03: refund.created, refund.updated and refund.failed settle a PENDING refund to REFUNDED or FAILED (once, with one in-app notification), matched by the Stripe refund id or metadata.refundId; a refund Stripe later fails (refund.failed, or refund.updated with status failed) after it succeeded moves REFUNDED to FAILED once, with one "Refund failed" notification. Handled events: payment_intent.succeeded, payment_intent.payment_failed, payment_intent.canceled, refund.created, refund.updated, refund.failed; any other event is acknowledged and ignored.',
  })
  @ApiHeader({ name: 'Stripe-Signature', required: true })
  @ApiOkResponse({ schema: { example: { received: true } } })
  @ApiErrorResponses(400)
  @ApiResponse({
    status: 500,
    type: ErrorResponseDto,
    description:
      'Applying the event failed and nothing was recorded, so Stripe redelivers it later',
  })
  async webhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature: string | undefined,
  ): Promise<{ received: true }> {
    await this.payments.handleWebhook(req.rawBody, signature);
    return { received: true };
  }

  @Post(':id/retry')
  @Roles(Role.User)
  @PaymentsRateLimit()
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'PAY-01 Retry a failed payment until the hold expires',
    description: `After a failed attempt (status FAILED, lastError says why), returns the same PaymentIntent's client secret to try again. If Stripe cancelled that PaymentIntent meanwhile, the old payment is closed (CANCELED) and a NEW payment with a new id and PaymentIntent is returned: use the id in this response from now on. Refused once the hold has expired (409 HOLD_EXPIRED). 503 when Stripe is unavailable; 503 PAYMENT_MISCONFIGURED when the publishable and secret keys belong to different Stripe accounts; the response includes \`publishableKey\`; 500 when Stripe refuses the request for good. ${HOW_TO_PAY}`,
  })
  @ApiParam({ name: 'id', description: 'Payment id' })
  @ApiOkResponse({ type: PaymentDto })
  @ApiErrorResponses(400, 404, 409, 429, 503)
  @ApiResponse({
    status: 500,
    type: ErrorResponseDto,
    description:
      'Stripe refused the request for a reason a retry cannot fix; logged for the team',
  })
  retry(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<PaymentDto> {
    return this.payments.retry(user, id);
  }

  @Get(':id')
  @Roles(Role.User, Role.Admin)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'PAY-01 View a payment (owner or admin)',
    description:
      "Status (REQUIRES_PAYMENT, SUCCEEDED, FAILED with lastError, CANCELED), amount, attempts and, once confirmed, the booking's reference. Only the owner or an admin; anyone else gets 404.",
  })
  @ApiParam({ name: 'id', description: 'Payment id' })
  @ApiOkResponse({ type: PaymentDto })
  @ApiErrorResponses(400, 404)
  findOne(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<PaymentDto> {
    return this.payments.findOne(user, id);
  }
}
