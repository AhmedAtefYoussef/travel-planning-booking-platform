import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Query,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser, Roles } from '../../common/auth/auth.decorators';
import { Role } from '../../common/auth/auth.types';
import type { AuthUser } from '../../common/auth/auth.types';
import type { Page } from '../../common/pagination/pagination';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import {
  ApiErrorResponses,
  ApiPaginatedResponse,
} from '../../common/swagger/api-responses.decorator';
import { AdminActionDto, ProviderStatusDto } from './dto/admin-actions.dto';
import {
  ProviderListItemDto,
  ProviderListQueryDto,
} from './dto/provider-directory.dto';
import { ProviderActivationService } from './provider-activation.service';
import { ProviderDirectoryService } from './provider-directory.service';
import {
  ParseProviderKindPipe,
  PROVIDER_KINDS,
  type ProviderKind,
} from './provider-kind.pipe';

const PROVIDER_TYPE = {
  name: 'type',
  enum: PROVIDER_KINDS,
  description: 'airline or hotel (anything else is 400 on `type`)',
  example: 'airline',
};
const PROVIDER_ID = {
  name: 'id',
  description: 'The airline or hotel id',
  example: '6730c5f1e4b0a1b2c3d4e5aa',
};

const REASON_EXAMPLES = {
  withReason: {
    summary: 'With a reason (kept in the audit log)',
    value: { reason: 'Operating licence expired' },
  },
  empty: { summary: 'No reason', value: {} },
  invalid: {
    summary: 'Rejected: unknown field (400)',
    value: { isActive: false },
  },
};

/** ACC-15: list, deactivate and reactivate an airline or hotel. */
@ApiTags('Admin: providers')
@Controller('admin/providers')
@Roles(Role.Admin)
export class ProviderActivationController {
  constructor(
    private readonly providers: ProviderActivationService,
    private readonly directory: ProviderDirectoryService,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary:
      'ACC-15 Admin lists airlines and hotels (providers page; provider picker of ACC-13)',
    description:
      'Admins only, read-only. Every airline and hotel, active or not, sorted by name (then id), 10 per page (GEN-05): id, type (AIRLINE or HOTEL), name, code (the airline IATA code; null for a hotel), cityId (the hotel city; null for an airline) and isActive. ' +
      'Use the id as providerId when creating a moderator (ACC-13), and the type with the id for PATCH /api/admin/providers/{type}/{id}/deactivate or /reactivate. ' +
      'Filters: type (airline or hotel, case-insensitive), q (case-insensitive part of the name or of the airline code, up to 100 characters, taken literally) and status (ACTIVE or INACTIVE).',
  })
  @ApiPaginatedResponse(ProviderListItemDto)
  @ApiErrorResponses(400)
  list(
    @Query() query: ProviderListQueryDto,
  ): Promise<Page<ProviderListItemDto>> {
    return this.directory.list(query);
  }

  @Patch(':type/:id/deactivate')
  @ApiOperation({
    summary: 'ACC-15 Admin deactivates an airline or hotel',
    description:
      'Admins only. Sets isActive to false: the provider is hidden from search and new holds on it get 409 PROVIDER_INACTIVE; existing Confirmed bookings stay valid. ' +
      'In one transaction every moderator of the provider, and each distinct traveller holding a live (upcoming) Confirmed booking with it, receives a PROVIDER_DEACTIVATED notification (GEN-01; the traveller notice says the booking remains valid) and the action is recorded in the audit log ' +
      'as DEACTIVATE_PROVIDER on AIRLINE or HOTEL (GEN-07). An unknown id, or a hotel id under `airline`, is 404; an already deactivated provider is 409.',
  })
  @ApiParam(PROVIDER_TYPE)
  @ApiParam(PROVIDER_ID)
  @ApiBody({ type: AdminActionDto, required: false, examples: REASON_EXAMPLES })
  @ApiOkResponse({
    type: ProviderStatusDto,
    description: 'The provider, now inactive',
  })
  @ApiErrorResponses(400, 404, 409)
  deactivate(
    @CurrentUser() admin: AuthUser,
    @Param('type', ParseProviderKindPipe) type: ProviderKind,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: AdminActionDto,
  ): Promise<ProviderStatusDto> {
    return this.providers.setActive(admin, type, id, false, dto.reason);
  }

  @Patch(':type/:id/reactivate')
  @ApiOperation({
    summary: 'ACC-15 Admin reactivates an airline or hotel',
    description:
      'Admins only. Sets isActive back to true: the provider appears in search and can be booked again. In one transaction its moderators and each distinct traveller holding a live (upcoming) Confirmed booking with it receive a ' +
      'PROVIDER_REACTIVATED notification (GEN-01) and the action is recorded as REACTIVATE_PROVIDER (GEN-07). ' +
      'An unknown id is 404; a provider that is already active is 409.',
  })
  @ApiParam(PROVIDER_TYPE)
  @ApiParam(PROVIDER_ID)
  @ApiBody({ type: AdminActionDto, required: false, examples: REASON_EXAMPLES })
  @ApiOkResponse({
    type: ProviderStatusDto,
    description: 'The provider, now active',
  })
  @ApiErrorResponses(400, 404, 409)
  reactivate(
    @CurrentUser() admin: AuthUser,
    @Param('type', ParseProviderKindPipe) type: ProviderKind,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: AdminActionDto,
  ): Promise<ProviderStatusDto> {
    return this.providers.setActive(admin, type, id, true, dto.reason);
  }
}
