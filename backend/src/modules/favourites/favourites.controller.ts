import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  Param,
  PipeTransform,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser, Roles } from '../../common/auth/auth.decorators';
import { Role } from '../../common/auth/auth.types';
import type { AuthUser } from '../../common/auth/auth.types';
import { ValidationFailedException } from '../../common/errors/app.exception';
import type { Page } from '../../common/pagination/pagination';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import {
  ApiErrorResponses,
  ApiPaginatedResponse,
} from '../../common/swagger/api-responses.decorator';
import {
  FavouriteIdsDto,
  FavouriteIdsQueryDto,
  FavouriteItemDto,
  FavouritesQueryDto,
  FavouriteStateDto,
} from './dto/favourite.dto';
import { FavouritesService } from './favourites.service';
import { FavouriteType } from './favourite-type';

const TYPE_PARAM = {
  name: 'type',
  enum: FavouriteType,
  description: 'HOTEL or ITINERARY',
} as const;
const TARGET_PARAM = {
  name: 'targetId',
  description: 'Hotel id or public itinerary id',
} as const;

/** `:type` must be HOTEL or ITINERARY; anything else is a 400 with a field error (GEN-02). */
@Injectable()
class ParseFavouriteTypePipe implements PipeTransform<unknown, FavouriteType> {
  transform(value: unknown): FavouriteType {
    if (value === FavouriteType.Hotel || value === FavouriteType.Itinerary) {
      return value;
    }
    throw new ValidationFailedException([
      { field: 'type', message: 'type must be HOTEL or ITINERARY' },
    ]);
  }
}
const typePipe = new ParseFavouriteTypePipe();

/** Favourites of a registered user (BON-02). `ids` is declared before the two-segment routes; none takes a bare id. */
@ApiTags('Favourites')
@Controller('favourites')
@Roles(Role.User)
export class FavouritesController {
  constructor(private readonly favourites: FavouritesService) {}

  @Get('ids')
  @ApiOperation({
    summary: 'BON-02 List my favourite ids',
    description:
      'Ids only (newest first), of one `type` or of both, so cards and detail pages can show a filled heart without loading summaries. Includes ids of targets that are not visible now; the list endpoint leaves those out.',
  })
  @ApiOkResponse({ type: FavouriteIdsDto })
  @ApiErrorResponses(400)
  ids(
    @CurrentUser() user: AuthUser,
    @Query() query: FavouriteIdsQueryDto,
  ): Promise<FavouriteIdsDto> {
    return this.favourites.ids(user, query.type);
  }

  @Get()
  @ApiOperation({
    summary: 'BON-02 List my favourites',
    description:
      'The caller’s saved hotels and public itineraries, newest saved first, 10 per page (GEN-05), each with a compact summary (`hotel` or `itinerary`, the other is null). Filter with `type`. A target that became private, hidden, deactivated or deleted is silently left out. An empty page is the empty state.',
  })
  @ApiPaginatedResponse(FavouriteItemDto)
  @ApiErrorResponses(400)
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: FavouritesQueryDto,
  ): Promise<Page<FavouriteItemDto>> {
    return this.favourites.list(user, query.page, query.type);
  }

  @Put(':type/:targetId')
  @HttpCode(200)
  @ApiOperation({
    summary: 'BON-02 Add to my favourites',
    description:
      'Idempotent: saving a target twice leaves one entry. 404 for an unknown or inactive hotel, and for an itinerary that is not public, is hidden by an admin or whose owner deactivated their account.',
  })
  @ApiParam(TYPE_PARAM)
  @ApiParam(TARGET_PARAM)
  @ApiOkResponse({ type: FavouriteStateDto })
  @ApiErrorResponses(400, 404)
  add(
    @CurrentUser() user: AuthUser,
    @Param('type', typePipe) type: FavouriteType,
    @Param('targetId', ParseObjectIdPipe) targetId: string,
  ): Promise<FavouriteStateDto> {
    return this.favourites.add(user, type, targetId);
  }

  @Delete(':type/:targetId')
  @ApiOperation({
    summary: 'BON-02 Remove from my favourites',
    description:
      'Idempotent: removing a target that is not saved (or no longer exists) still returns favourited: false. 404 is only for an unknown route.',
  })
  @ApiParam(TYPE_PARAM)
  @ApiParam(TARGET_PARAM)
  @ApiOkResponse({ type: FavouriteStateDto })
  @ApiErrorResponses(400, 404)
  remove(
    @CurrentUser() user: AuthUser,
    @Param('type', typePipe) type: FavouriteType,
    @Param('targetId', ParseObjectIdPipe) targetId: string,
  ): Promise<FavouriteStateDto> {
    return this.favourites.remove(user, type, targetId);
  }
}
