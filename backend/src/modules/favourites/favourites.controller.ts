import {
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser, Roles } from '../../common/auth/auth.decorators';
import { Role, type AuthUser } from '../../common/auth/auth.types';
import type { Page } from '../../common/pagination/pagination';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import {
  ApiErrorResponses,
  ApiPaginatedResponse,
} from '../../common/swagger/api-responses.decorator';
import { FavouriteDto, SavedFavouritesDto } from './dto/favourite.dto';
import {
  ListFavouritesQueryDto,
  SAVED_IDS_MAX,
  SavedFavouritesQueryDto,
} from './dto/favourites.query';
import { ParseFavouriteTypePipe } from './favourite-type.pipe';
import { FavouritesService } from './favourites.service';
import type { FavouriteType } from './schemas/favourite.schema';

const TYPE_PARAM = {
  name: 'type',
  description: 'hotel or itinerary',
  examples: {
    hotel: { summary: 'A hotel', value: 'hotel' },
    itinerary: { summary: 'A public itinerary', value: 'itinerary' },
    invalid: { summary: 'Invalid: 400', value: 'flight' },
  },
};

const ID_PARAM = {
  name: 'id',
  description:
    'Hotel id (from GET /api/hotels/search) or public itinerary id (from GET /api/itineraries/public/search)',
  examples: {
    valid: { summary: 'An id', value: '6af0eaaec77901aa9f228660' },
    invalid: { summary: 'Invalid: 400 (not an id)', value: 'not-an-id' },
  },
};

/**
 * Favourites (BON-02): a registered user saves hotels and public itineraries and views the list.
 * Travellers only (403 for admins and moderators); each user only ever sees their own (ACC-11).
 */
@ApiTags('favourites')
@Controller('favourites')
@Roles(Role.User)
export class FavouritesController {
  constructor(private readonly favourites: FavouritesService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'BON-02 List my favourites, newest first',
    description:
      "The caller's saved hotels and public itineraries, most recently saved first, 10 per page (GEN-05). type=HOTEL or type=ITINERARY keeps one kind. Each item carries its current details; one that is no longer available (hotel deactivated, itinerary made private, hidden or deleted) has available=false and no details, so it can be removed.",
  })
  @ApiQuery({
    name: 'type',
    required: false,
    enum: ['HOTEL', 'ITINERARY'],
    examples: {
      all: { summary: 'Both kinds', value: '' },
      hotels: { summary: 'Only hotels', value: 'HOTEL' },
      invalid: { summary: 'Invalid: 400', value: 'FLIGHT' },
    },
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    examples: {
      first: { summary: 'First page', value: 1 },
      invalid: { summary: 'Invalid: 400 (pages start at 1)', value: 0 },
    },
  })
  @ApiPaginatedResponse(FavouriteDto)
  @ApiErrorResponses(400)
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListFavouritesQueryDto,
  ): Promise<Page<FavouriteDto>> {
    return this.favourites.list(user, query);
  }

  @Get('saved')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'BON-02 Which of these hotels or itineraries have I saved?',
    description: `For the heart buttons on a page of results: returns the asked ids that are in the caller's favourites. Up to ${SAVED_IDS_MAX} ids per call, comma-separated.`,
  })
  @ApiOkResponse({ type: SavedFavouritesDto })
  @ApiErrorResponses(400)
  saved(
    @CurrentUser() user: AuthUser,
    @Query() query: SavedFavouritesQueryDto,
  ): Promise<SavedFavouritesDto> {
    return this.favourites.saved(user, query.type, query.ids);
  }

  @Put(':type/:id')
  @ApiOperation({
    summary: 'BON-02 Save a hotel or a public itinerary to my favourites',
    description:
      "Idempotent: saving it again returns the same entry. Only an active hotel or an itinerary anyone can open (public, not hidden, author active) can be saved; anything else, including another user's private itinerary, is the same 404 as an unknown id.",
  })
  @ApiParam(TYPE_PARAM)
  @ApiParam(ID_PARAM)
  @ApiOkResponse({ type: FavouriteDto })
  @ApiErrorResponses(400, 404)
  save(
    @CurrentUser() user: AuthUser,
    @Param('type', ParseFavouriteTypePipe) type: FavouriteType,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<FavouriteDto> {
    return this.favourites.save(user, type, id);
  }

  @Delete(':type/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'BON-02 Remove a hotel or an itinerary from my favourites',
    description:
      'Idempotent: 204 whether or not it was saved, and also for an item that no longer exists.',
  })
  @ApiParam(TYPE_PARAM)
  @ApiParam(ID_PARAM)
  @ApiNoContentResponse({ description: 'Not in the favourites any more' })
  @ApiNotFoundResponse({
    description:
      'Not returned by this operation: an item that is not saved or no longer exists still answers 204, so a hotel or itinerary that has gone can always be removed.',
  })
  @ApiErrorResponses(400)
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('type', ParseFavouriteTypePipe) type: FavouriteType,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<void> {
    await this.favourites.remove(user, type, id);
  }
}
