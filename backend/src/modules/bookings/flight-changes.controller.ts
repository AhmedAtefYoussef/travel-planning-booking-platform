import { Body, Controller, Param, Patch } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser, Roles } from '../../common/auth/auth.decorators';
import { Role, type AuthUser } from '../../common/auth/auth.types';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { ApiErrorResponses } from '../../common/swagger/api-responses.decorator';
import { ChangeFlightDto, FlightChangeDto } from './dto/flight-change.dto';
import { FlightChangesService } from './flight-changes.service';

/** FLT-27 (bonus): change the flight or date of the caller's own Confirmed flight booking. */
@ApiTags('Flight bookings')
@Controller('flight-bookings')
export class FlightChangesController {
  constructor(private readonly changes: FlightChangesService) {}

  @Patch(':id/change-flight')
  @Roles(Role.User)
  @ApiOperation({
    summary: "FLT-27 (bonus) Change a Confirmed booking's flight or date",
    description:
      'Owner only (anyone else gets 404). The booking must be CONFIRMED and the segment not yet departed. The new flight must fly the same route in the same cabin class for the same airline (the terms you accepted keep applying), be Scheduled and have seats for all passengers (409 INSUFFICIENT_INVENTORY otherwise). The difference is the new fare minus the old fare for the same passengers, both at current fares. A higher fare holds the new seats for 10 minutes and returns status PENDING_PAYMENT: pay it with POST /api/payments {bookingType: FLIGHT_CHANGE, bookingId: <change id>}; the swap happens when Stripe confirms. A lower or equal fare is swapped at once and the difference is refunded to the original payment (PAY-03). The old seats, and any seats you chose on them (FLT-28), are released on the swap. A booking can be changed once (409 CHANGE_ALREADY_USED); changes to another route, cabin or airline are 409 CHANGE_NOT_ALLOWED.',
  })
  @ApiParam({ name: 'id', description: 'Flight booking id' })
  @ApiOkResponse({ type: FlightChangeDto })
  @ApiErrorResponses(400, 404, 409)
  change(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: ChangeFlightDto,
  ): Promise<FlightChangeDto> {
    return this.changes.change(user, id, dto);
  }
}
