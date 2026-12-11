import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBody,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser, Roles } from '../../common/auth/auth.decorators';
import { Role } from '../../common/auth/auth.types';
import type { AuthUser } from '../../common/auth/auth.types';
import {
  PaginationQueryDto,
  type Page,
} from '../../common/pagination/pagination';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import {
  ApiErrorResponses,
  ApiPaginatedResponse,
} from '../../common/swagger/api-responses.decorator';
import { BudgetsService } from './budgets.service';
import {
  BudgetEntryDto,
  BudgetSummaryDto,
  BudgetSummaryQueryDto,
  CreateBudgetEntryDto,
  CreateTransportCostDto,
  LinkBookingDto,
  LinkedBookingDto,
  TransportCostDto,
  UpdateBudgetEntryDto,
  UpdateTransportCostDto,
} from './dto/budget.dto';

export const ITINERARY_PARAM = {
  name: 'id',
  description: 'Itinerary id',
  examples: {
    valid: { summary: 'An itinerary id', value: '6af0f1c2c77901aa9f228700' },
    invalid: { summary: 'Invalid: 400 (not an id)', value: 'not-an-id' },
  },
};

const DAY_PARAM = {
  name: 'dayId',
  description: 'Day id (days[]._id of the itinerary)',
  example: '6af0f1c2c77901aa9f228800',
};

/**
 * Itinerary budgets (brief section 6.5): ITN-14 budget entries, ITN-16 intercity transport costs and
 * the ITN-18 summary converted to one currency, and ITN-27 linked bookings. Only the itinerary's owner
 * changes amounts.
 */
@ApiTags('Budgets')
@Controller()
@Roles(Role.User)
export class BudgetsController {
  constructor(private readonly budgets: BudgetsService) {}

  @Post('itineraries/:id/days/:dayId/budgets')
  @ApiOperation({
    summary: 'ITN-14 Add a budget entry to a day',
    description:
      'Category FOOD, ACCOMMODATION, IN_CITY_TRANSPORT or ACTIVITIES; a non-negative whole amount in minor units of a supported currency. Only the itinerary owner may add (anyone else gets 404). A day that is not in the itinerary is 404.',
  })
  @ApiParam(ITINERARY_PARAM)
  @ApiParam(DAY_PARAM)
  @ApiBody({
    type: CreateBudgetEntryDto,
    examples: {
      food: {
        summary: 'Food, 255.00 EGP',
        value: { category: 'FOOD', amountMinor: 25500, currency: 'EGP' },
      },
      invalid: {
        summary: 'Invalid: negative amount, unknown category',
        value: { category: 'SHOPPING', amountMinor: -1, currency: 'EGP' },
      },
    },
  })
  @ApiCreatedResponse({ type: BudgetEntryDto })
  @ApiErrorResponses(400, 404)
  addEntry(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Param('dayId', ParseObjectIdPipe) dayId: string,
    @Body() dto: CreateBudgetEntryDto,
  ): Promise<BudgetEntryDto> {
    return this.budgets.addEntry(user, id, dayId, dto);
  }

  @Patch('budgets/:id')
  @ApiOperation({
    summary: 'ITN-14 Edit a budget entry',
    description:
      'Send any subset of category, amountMinor, currency and note. Only the itinerary owner may edit (404 otherwise). The amount and currency of a row linked from a booking (ITN-27) are read-only: 409 LINKED_BOOKING_READ_ONLY.',
  })
  @ApiParam({ name: 'id', description: 'Budget entry id' })
  @ApiBody({
    type: UpdateBudgetEntryDto,
    examples: {
      amount: { summary: 'Change the amount', value: { amountMinor: 30000 } },
      invalid: {
        summary: 'Invalid: amount cannot be null',
        value: { amountMinor: null },
      },
    },
  })
  @ApiOkResponse({ type: BudgetEntryDto })
  @ApiErrorResponses(400, 404, 409)
  updateEntry(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateBudgetEntryDto,
  ): Promise<BudgetEntryDto> {
    return this.budgets.updateEntry(user, id, dto);
  }

  @Delete('budgets/:id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'ITN-14 Delete a budget entry',
    description: 'Only the itinerary owner may delete (404 otherwise).',
  })
  @ApiParam({ name: 'id', description: 'Budget entry id' })
  @ApiNoContentResponse({ description: 'Deleted' })
  @ApiErrorResponses(400, 404)
  removeEntry(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<void> {
    return this.budgets.removeEntry(user, id);
  }

  @Post('itineraries/:id/transport-costs')
  @ApiOperation({
    summary: 'ITN-16 Add an intercity transport cost',
    description:
      'Mode, from-city and to-city (reference city ids, different from each other), a non-negative amount in minor units of a supported currency, and the itinerary day it happens on. Only the itinerary owner may add (404 otherwise).',
  })
  @ApiParam(ITINERARY_PARAM)
  @ApiBody({
    type: CreateTransportCostDto,
    examples: {
      train: {
        summary: 'Train Cairo to Alexandria, 150.00 EGP',
        value: {
          dayId: '6af0f1c2c77901aa9f228800',
          mode: 'TRAIN',
          fromCityId: 'cairo',
          toCityId: 'alexandria',
          amountMinor: 15000,
          currency: 'EGP',
        },
      },
      invalid: {
        summary: 'Invalid: same city twice, unknown mode',
        value: {
          dayId: '6af0f1c2c77901aa9f228800',
          mode: 'ROCKET',
          fromCityId: 'cairo',
          toCityId: 'cairo',
          amountMinor: 100,
          currency: 'EGP',
        },
      },
    },
  })
  @ApiCreatedResponse({ type: TransportCostDto })
  @ApiErrorResponses(400, 404)
  addTransport(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: CreateTransportCostDto,
  ): Promise<TransportCostDto> {
    return this.budgets.addTransport(user, id, dto);
  }

  @Post('itineraries/:id/bookings')
  @ApiOperation({
    summary: 'ITN-27 Link a booked flight or hotel to an itinerary day (bonus)',
    description:
      "Links one of the caller's Confirmed or Completed bookings to a day of their itinerary, feeding the budget: a flight booking becomes an intercity transport cost (mode FLIGHT, from the outbound leg's departure city to its arrival city) and a hotel reservation an ACCOMMODATION budget entry, both with the booking's total and currency, so the budget summary counts them. Their amount and currency are read-only (409 LINKED_BOOKING_READ_ONLY on PATCH); deleting the row unlinks the booking. Only the itinerary owner may link (404 otherwise); another user's booking answers 404, a booking that is not Confirmed or Completed 409 BOOKING_NOT_CONFIRMED, and one already linked to this itinerary 409 BOOKING_ALREADY_LINKED.",
  })
  @ApiParam(ITINERARY_PARAM)
  @ApiBody({
    type: LinkBookingDto,
    examples: {
      hotel: {
        summary: 'Link a hotel stay to its first night',
        value: {
          type: 'HOTEL',
          bookingId: '6af0f1c2c77901aa9f228a00',
          dayId: '6af0f1c2c77901aa9f228800',
        },
      },
      flight: {
        summary: 'Link a flight to the day it departs',
        value: {
          type: 'FLIGHT',
          bookingId: '6af0f1c2c77901aa9f228a10',
          dayId: '6af0f1c2c77901aa9f228800',
        },
      },
      invalid: {
        summary: 'Invalid: unknown type, not an id',
        value: { type: 'TRAIN', bookingId: 'abc', dayId: 'xyz' },
      },
    },
  })
  @ApiCreatedResponse({ type: LinkedBookingDto })
  @ApiErrorResponses(400, 404, 409)
  linkBooking(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: LinkBookingDto,
  ): Promise<LinkedBookingDto> {
    return this.budgets.linkBooking(user, id, dto);
  }

  @Patch('transport-costs/:id')
  @ApiOperation({
    summary: 'ITN-16 Edit a transport cost',
    description:
      'Send any subset of dayId, mode, fromCityId, toCityId, amountMinor and currency. Only the itinerary owner may edit (404 otherwise). The amount and currency of a row linked from a booking (ITN-27) are read-only: 409 LINKED_BOOKING_READ_ONLY.',
  })
  @ApiParam({ name: 'id', description: 'Transport cost id' })
  @ApiBody({
    type: UpdateTransportCostDto,
    examples: {
      mode: { summary: 'Switch to bus', value: { mode: 'BUS' } },
      invalid: {
        summary: 'Invalid: negative amount',
        value: { amountMinor: -5 },
      },
    },
  })
  @ApiOkResponse({ type: TransportCostDto })
  @ApiErrorResponses(400, 404, 409)
  updateTransport(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateTransportCostDto,
  ): Promise<TransportCostDto> {
    return this.budgets.updateTransport(user, id, dto);
  }

  @Delete('transport-costs/:id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'ITN-16 Delete a transport cost',
    description: 'Only the itinerary owner may delete (404 otherwise).',
  })
  @ApiParam({ name: 'id', description: 'Transport cost id' })
  @ApiNoContentResponse({ description: 'Deleted' })
  @ApiErrorResponses(400, 404)
  removeTransport(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<void> {
    return this.budgets.removeTransport(user, id);
  }

  @Get('itineraries/:id/budgets')
  @ApiOperation({
    summary: 'ITN-14 List the budget entries of an itinerary',
    description:
      'Every stored budget entry (id, day, category, amount in its own currency, note), oldest first, 10 per page (GEN-05); an empty page means none yet. Use the ids to edit or delete (PATCH/DELETE /budgets/:id). Same read access as the budget summary: the owner, or signed-in users when the itinerary is public; anyone else gets 404.',
  })
  @ApiParam(ITINERARY_PARAM)
  @ApiPaginatedResponse(BudgetEntryDto)
  @ApiErrorResponses(400, 404)
  listEntries(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Query() query: PaginationQueryDto,
  ): Promise<Page<BudgetEntryDto>> {
    return this.budgets.listEntries(user, id, query.page);
  }

  @Get('itineraries/:id/transport-costs')
  @ApiOperation({
    summary: 'ITN-16 List the intercity transport costs of an itinerary',
    description:
      'Every stored transport cost (id, day, mode, from-city, to-city, amount in its own currency), oldest first, 10 per page (GEN-05); an empty page means none yet. Use the ids to edit or delete (PATCH/DELETE /transport-costs/:id). Same read access as the budget summary: the owner, or signed-in users when the itinerary is public; anyone else gets 404.',
  })
  @ApiParam(ITINERARY_PARAM)
  @ApiPaginatedResponse(TransportCostDto)
  @ApiErrorResponses(400, 404)
  listTransports(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Query() query: PaginationQueryDto,
  ): Promise<Page<TransportCostDto>> {
    return this.budgets.listTransports(user, id, query.page);
  }

  @Get('itineraries/:id/budget-summary')
  @ApiOperation({
    summary: 'ITN-14 / ITN-18 Budget totals by category, day and city group',
    description:
      "Budget entries, activity costs (counted under ACTIVITIES) and intercity transport, each converted to one currency: ?currency=, else the caller's preferred currency (ACC-09), else the platform currency. Conversion uses the newest daily cached exchange rate (the last cached one when the rate API is down) and shows the rate date. 503 EXCHANGE_RATE_UNAVAILABLE when no rate has ever been cached for a currency. Visible to the owner, and to signed-in users when the itinerary is public.",
  })
  @ApiParam(ITINERARY_PARAM)
  @ApiOkResponse({ type: BudgetSummaryDto })
  @ApiErrorResponses(400, 404, 503)
  summary(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Query() query: BudgetSummaryQueryDto,
  ): Promise<BudgetSummaryDto> {
    return this.budgets.summary(user, id, query.currency);
  }
}
