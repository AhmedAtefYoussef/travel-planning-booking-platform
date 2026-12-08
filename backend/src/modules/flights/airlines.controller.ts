import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser, Public, Roles } from '../../common/auth/auth.decorators';
import { Role } from '../../common/auth/auth.types';
import type { AuthUser } from '../../common/auth/auth.types';
import {
  UPLOAD_LIMITS,
  type UploadedFileLike,
} from '../../common/contracts/services.contract';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import type { Page } from '../../common/pagination/pagination';
import {
  ApiErrorResponses,
  ApiPaginatedResponse,
} from '../../common/swagger/api-responses.decorator';
import { ImageFilesInterceptor } from '../uploads';
import { AirlinesService } from './airlines.service';
import { AirlineFlightsQueryDto } from './dto/airline-flights.dto';
import { FlightDto } from './dto/flight.dto';
import { FlightsService } from './flights.service';
import {
  AirlineDto,
  BaggagePolicyDto,
  CancellationPolicyDto,
  CreateAirlineDto,
  RefundPreviewDto,
  RefundPreviewQueryDto,
  UpdateAirlineDto,
} from './dto/airline.dto';

/**
 * Airline profiles (FLT-01). Admins create airlines; the moderator assigned to an airline edits it.
 * Stub auth until ACC-11: x-dev-user `ADMIN` or `AIRLINE_MODERATOR:<userId>:<airlineId>`.
 */
@ApiTags('Airlines')
@Controller('airlines')
export class AirlinesController {
  constructor(
    private readonly airlines: AirlinesService,
    private readonly flights: FlightsService,
  ) {}

  @Post()
  @Roles(Role.Admin)
  @ApiOperation({
    summary: 'FLT-01 Admin creates an airline profile',
    description:
      'Name 2-100 characters; code 2-3 letters or digits, unique (409 if taken), stored in capitals; optional http(s) logo URL. New airlines are active with an empty cancellation policy.',
  })
  @ApiBody({
    type: CreateAirlineDto,
    examples: {
      valid: {
        summary: 'Valid airline',
        value: {
          name: 'EgyptAir',
          code: 'MS',
          logoUrl: '/uploads/airlines/3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e.png',
        },
      },
      invalid: {
        summary: 'Invalid: short name, bad code, bad logo URL',
        value: { name: 'E', code: 'EGYPT', logoUrl: 'not-a-url' },
      },
    },
  })
  @ApiCreatedResponse({ type: AirlineDto })
  @ApiErrorResponses(400, 409)
  create(
    @Body() dto: CreateAirlineDto,
    @CurrentUser() admin: AuthUser,
  ): Promise<AirlineDto> {
    return this.airlines.create(dto, admin);
  }

  @Get(':id')
  @Public()
  @ApiOperation({
    summary: 'FLT-01 View an airline profile',
    description:
      'Public: guests see the airline on flight results and details (brief section 4).',
  })
  @ApiParam({ name: 'id', description: 'Airline id' })
  @ApiOkResponse({ type: AirlineDto })
  @ApiErrorResponses(400, 404)
  findOne(@Param('id', ParseObjectIdPipe) id: string): Promise<AirlineDto> {
    return this.airlines.findById(id);
  }

  @Patch(':id')
  @Roles(Role.AirlineModerator)
  @ApiOperation({
    summary:
      "FLT-01 Airline moderator edits their airline's name, code or logo",
    description:
      'Only the moderator assigned to this airline may edit it (403 otherwise, ACC-11). Send any subset of name, code and logoUrl; a code already used by another airline returns 409.',
  })
  @ApiParam({ name: 'id', description: 'Airline id' })
  @ApiBody({
    type: UpdateAirlineDto,
    examples: {
      rename: {
        summary: 'Change the name',
        value: { name: 'EgyptAir Express' },
      },
      logo: {
        summary: 'Change the logo',
        value: {
          logoUrl: '/uploads/airlines/3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e.png',
        },
      },
      removeLogo: {
        summary: 'Remove the logo',
        value: { logoUrl: null },
      },
      invalid: {
        summary: 'Invalid: name and code cannot be null',
        value: { name: null, code: null },
      },
    },
  })
  @ApiOkResponse({ type: AirlineDto })
  @ApiErrorResponses(400, 404, 409)
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateAirlineDto,
  ): Promise<AirlineDto> {
    return this.airlines.update(user, id, dto);
  }

  @Put(':id/logo')
  @Roles(Role.Admin, Role.AirlineModerator)
  @UseInterceptors(ImageFilesInterceptor('logo', UPLOAD_LIMITS.maxAirlineLogos))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'GEN-08 / FLT-01 Upload or replace the airline logo',
    description:
      'Send exactly one JPG or PNG file, at most 5 MB, in the multipart field "logo"; an airline has one logo. The type is read from the file content (a text file renamed .png is refused). A second file in the same request, a larger file or another type is 400 with fieldErrors on "logo" and nothing changes. The file is stored on the server under a new random name and logoUrl becomes /uploads/airlines/<id>.jpg|png (served without the /api prefix); the previous uploaded logo file is deleted. Allowed: an admin, or the moderator assigned to this airline (the moderator of another airline gets 403). A change by an admin is recorded in the audit log as SET_AIRLINE_LOGO (GEN-07), with the image id only; changes by the airline moderator are not.',
  })
  @ApiParam({ name: 'id', description: 'Airline id' })
  @ApiBody({
    description:
      'multipart/form-data with one file in "logo" (JPG or PNG, 5 MB). Invalid: two files, a 5 MB + 1 byte file, a PDF or text file.',
    schema: {
      type: 'object',
      required: ['logo'],
      properties: { logo: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOkResponse({
    type: AirlineDto,
    description: 'The airline with its new /uploads/airlines/... logoUrl',
  })
  @ApiErrorResponses(400, 404)
  setLogo(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @UploadedFiles() files: UploadedFileLike[] | undefined,
  ): Promise<AirlineDto> {
    return this.airlines.setLogo(user, id, files ?? []);
  }

  @Put(':id/baggage-policy')
  @Roles(Role.AirlineModerator)
  @ApiOperation({
    summary:
      'FLT-08 Set the extra baggage policy (price per extra bag, max per passenger)',
    description:
      "Only the moderator of this airline. pricePerBagMinor is a whole number of minor units > 0; maxExtraBagsPerPassenger is a whole number >= 0 (0 = no extra bags). Each extra bag has the same maximum weight as the cabin's free baggage allowance (cabins[].maxKgPerBag, FLT-04). Replaces any previous policy; existing bookings keep the policy they accepted (PAY-02).",
  })
  @ApiParam({ name: 'id', description: 'Airline id' })
  @ApiBody({
    type: BaggagePolicyDto,
    examples: {
      valid: {
        summary: '40.00 per extra bag, up to 2 per passenger',
        value: { pricePerBagMinor: 4000, maxExtraBagsPerPassenger: 2 },
      },
      noExtras: {
        summary: 'No extra bags allowed',
        value: { pricePerBagMinor: 4000, maxExtraBagsPerPassenger: 0 },
      },
      invalid: {
        summary: 'Invalid: free extra bags, negative cap',
        value: { pricePerBagMinor: 0, maxExtraBagsPerPassenger: -1 },
      },
    },
  })
  @ApiOkResponse({ type: AirlineDto })
  @ApiErrorResponses(400, 404)
  setBaggagePolicy(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: BaggagePolicyDto,
  ): Promise<AirlineDto> {
    return this.airlines.setBaggagePolicy(user, id, dto);
  }

  @Put(':id/cancellation-policy')
  @Roles(Role.AirlineModerator)
  @ApiOperation({
    summary:
      'FLT-09 Set the cancellation tiers (days-before threshold, refund %)',
    description:
      'Only the moderator of this airline. Sends the full list of tiers and replaces the previous one. Each daysBefore is a whole number >= 0 and unique (a repeat is a 400 on that tier); each refundPercent is 0-100 with up to two decimals. An empty list means cancellations are never refunded. Tiers are returned sorted by daysBefore. Existing bookings keep the policy they accepted (PAY-02).',
  })
  @ApiParam({ name: 'id', description: 'Airline id' })
  @ApiBody({
    type: CancellationPolicyDto,
    examples: {
      valid: {
        summary: '100% at 30+ days, 50% at 7+ days, 25% at 1+ day',
        value: {
          tiers: [
            { daysBefore: 30, refundPercent: 100 },
            { daysBefore: 7, refundPercent: 50 },
            { daysBefore: 1, refundPercent: 25 },
          ],
        },
      },
      noRefunds: {
        summary: 'No refunds at all',
        value: { tiers: [] },
      },
      duplicate: {
        summary: 'Invalid: the threshold 7 is used twice',
        value: {
          tiers: [
            { daysBefore: 7, refundPercent: 50 },
            { daysBefore: 7, refundPercent: 40 },
          ],
        },
      },
      invalid: {
        summary: 'Invalid: negative/fractional days, refund above 100%',
        value: {
          tiers: [
            { daysBefore: -1, refundPercent: 50 },
            { daysBefore: 2.5, refundPercent: 120 },
          ],
        },
      },
    },
  })
  @ApiOkResponse({ type: AirlineDto })
  @ApiErrorResponses(400, 404)
  setCancellationPolicy(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: CancellationPolicyDto,
  ): Promise<AirlineDto> {
    return this.airlines.setCancellationPolicy(user, id, dto);
  }

  @Get(':id/flights')
  @Roles(Role.AirlineModerator)
  @ApiOperation({
    summary: "FLT-03 Airline moderator lists their airline's flights",
    description:
      "For the moderator dashboard (FE-07). Only the moderator assigned to this airline (403 otherwise, ACC-11); 404 if that airline no longer exists. 10 per page (GEN-05), soonest departure first, each time also in the airport's local time (GEN-06). Without status every flight is listed, including Cancelled and Departed ones, so their bookings and passenger list (FLT-29) stay reachable.",
  })
  @ApiParam({ name: 'id', description: 'Airline id' })
  @ApiPaginatedResponse(FlightDto)
  @ApiErrorResponses(400, 404)
  listFlights(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Query() query: AirlineFlightsQueryDto,
  ): Promise<Page<FlightDto>> {
    return this.flights.listForAirline(user, id, query);
  }

  @Get(':id/cancellation-policy/refund-preview')
  @Public()
  @ApiOperation({
    summary:
      'FLT-09 Preview which cancellation tier applies N days before departure',
    description:
      "Applies the FLT-09 rule to this airline's tiers: the tier with the highest threshold not exceeding daysRemaining is used; if none applies the refund is 0%. Example with tiers 30/100%, 7/50%, 1/25%: 10 days gives 50%, 7 days gives 50%, 0 days gives 0%.",
  })
  @ApiParam({ name: 'id', description: 'Airline id' })
  @ApiOkResponse({ type: RefundPreviewDto })
  @ApiErrorResponses(400, 404)
  previewRefund(
    @Param('id', ParseObjectIdPipe) id: string,
    @Query() query: RefundPreviewQueryDto,
  ): Promise<RefundPreviewDto> {
    return this.airlines.previewRefund(id, query.daysRemaining);
  }
}
