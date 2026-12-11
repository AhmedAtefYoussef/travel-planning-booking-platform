import { Controller, Get, Header, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/auth/auth.decorators';
import { Role } from '../../common/auth/auth.types';
import { ApiErrorResponses } from '../../common/swagger/api-responses.decorator';
import { AdminAnalyticsService } from './admin-analytics.service';
import {
  AdminAnalyticsDto,
  AdminAnalyticsQueryDto,
} from './dto/admin-analytics.dto';

/** BON-01: bookings and revenue per provider over a period. */
@ApiTags('Admin: analytics')
@Controller('admin/analytics')
export class AdminAnalyticsController {
  constructor(private readonly analytics: AdminAnalyticsService) {}

  @Get()
  @Roles(Role.Admin)
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'BON-01 Admin analytics: bookings and revenue per provider',
    description:
      'A payment belongs to the period when it was captured (Payment.paidAt, UTC calendar days from and to, both included); its booking is then counted for the provider (the airline of the outbound flight, or the hotel). bookingsCount is the confirmed and completed bookings, cancelledCount the cancelled ones; grossRevenueMinor sums the captured payments, refundedMinor the pending and refunded refunds of those payments (a refund counts in the period of its payment), netRevenueMinor is the difference. Money is in minor units of the platform currency (PAY-04). Also returns totals and a zero-filled daily series (bookings and net revenue by capture day). from and to are YYYY-MM-DD; the default is the last 30 days; to before from, or more than 366 days, is 400. type (airline or hotel) narrows the providers. Admins only.',
  })
  @ApiOkResponse({ type: AdminAnalyticsDto })
  @ApiErrorResponses(400)
  get(@Query() query: AdminAnalyticsQueryDto): Promise<AdminAnalyticsDto> {
    return this.analytics.get(query);
  }
}
