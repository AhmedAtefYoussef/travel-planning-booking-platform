import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsOptional, Max, Min } from 'class-validator';
import { IsWholeNumber } from '../../common/validation';
import { CurrentUser, Roles } from '../../common/auth/auth.decorators';
import { Role, type AuthUser } from '../../common/auth/auth.types';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { ApiErrorResponses } from '../../common/swagger/api-responses.decorator';
import { SeatMapDto, SelectSeatDto } from './dto/seat.dto';
import { FlightSeatsService } from './flight-seats.service';

class SeatMapQuery {
  @Type(() => Number)
  @IsOptional()
  @IsWholeNumber('segment must be 0 or 1')
  @Min(0)
  @Max(1)
  segment?: number;
}

/** FLT-28 (bonus): seat selection on the caller's own flight bookings. */
@ApiTags('Flight bookings')
@Controller('flight-bookings')
export class FlightSeatsController {
  constructor(private readonly seats: FlightSeatsService) {}

  @Get(':id/seats')
  @Roles(Role.User)
  @ApiOperation({
    summary: 'FLT-28 (bonus) See the seat map of a booking segment',
    description:
      'Owner only (anyone else gets 404). Lists the seats of the booked cabin that are still free, the seats held by other bookings, and your own picks. The map is the cabin capacity laid out in rows of A-F. `segment` is 0 for the outbound flight (default) or 1 for the return of a round trip.',
  })
  @ApiParam({ name: 'id', description: 'Flight booking id' })
  @ApiQuery({ name: 'segment', required: false, example: 0 })
  @ApiOkResponse({ type: SeatMapDto })
  @ApiErrorResponses(400, 404, 409)
  seatMap(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Query() query: SeatMapQuery,
  ): Promise<SeatMapDto> {
    return this.seats.seatMap(user, id, query.segment ?? 0);
  }

  @Patch(':id/seat')
  @Roles(Role.User)
  @ApiOperation({
    summary: 'FLT-28 (bonus) Choose or change a passenger seat',
    description:
      'Owner only. While the booking awaits payment (hold not expired) or is CONFIRMED and the flight has not departed. One seat per passenger and segment; infants have no seat. A seat held by another active booking returns 409 SEAT_TAKEN, and two simultaneous requests for one seat can never both succeed. A seat whose booking expired or was cancelled is free again. Returns the updated seat map.',
  })
  @ApiParam({ name: 'id', description: 'Flight booking id' })
  @ApiOkResponse({ type: SeatMapDto })
  @ApiErrorResponses(400, 404, 409)
  select(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: SelectSeatDto,
  ): Promise<SeatMapDto> {
    return this.seats.select(user, id, dto);
  }
}
