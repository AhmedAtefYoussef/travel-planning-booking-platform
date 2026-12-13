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

/** BON-01 (bonus): the admin analytics dashboard. */
@ApiTags('Admin: analytics')
@Controller('admin/analytics')
export class AdminAnalyticsController {
  constructor(private readonly analytics: AdminAnalyticsService) {}

  @Get()
  @Roles(Role.Admin)
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary:
      'BON-01 Admin sees bookings and revenue per provider over a period',
    description:
      'For each provider (the airline of the outbound flight, or the hotel) with at least one booking paid in the period: how many bookings were paid, how many of those were cancelled afterwards, the amount paid, the amount refunded or being refunded (failed refunds excluded) and the revenue (paid minus refunded), all in minor units of the platform currency (PAY-04), highest revenue first, with totals. The period is from and to (YYYY-MM-DD, UTC, both included) on the day the payment was confirmed; to before from, or a period over 366 days, is 400. Read-only. Admins only.',
  })
  @ApiOkResponse({ type: AdminAnalyticsDto })
  @ApiErrorResponses(400)
  summary(@Query() query: AdminAnalyticsQueryDto): Promise<AdminAnalyticsDto> {
    return this.analytics.summary(query);
  }
}
