import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBody,
  ApiExtraModels,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { CurrentUser, Public, Roles } from '../../common/auth/auth.decorators';
import { Role, type AuthUser } from '../../common/auth/auth.types';
import {
  PaginatedResponseDto,
  PaginationQueryDto,
} from '../../common/pagination/pagination';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { ApiErrorResponses } from '../../common/swagger/api-responses.decorator';
import {
  HotelRatingDto,
  ReplyToReviewDto,
  ReviewDto,
  UpdateReviewDto,
} from './dto/review.dto';
import { ReviewsService, type HotelReviewsPage } from './reviews.service';

/** HTL-23: the author edits or deletes their review. HTL-26: the hotel moderator replies to it. */
@ApiTags('reviews')
@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Patch(':id')
  @Roles(Role.User)
  @ApiOperation({
    summary: 'HTL-23 Edit my hotel review',
    description:
      'Change the rating (whole number 1-5), the text (at most 1000 characters; "" removes it) or both. Only the review\'s author may edit it (403 for anyone else, 404 for an unknown id). The hotel\'s average rating is recalculated in the same transaction.',
  })
  @ApiParam({ name: 'id', description: 'Review id' })
  @ApiBody({
    type: UpdateReviewDto,
    examples: {
      rating: { summary: 'New rating', value: { rating: 4 } },
      both: {
        summary: 'Rating and text',
        value: { rating: 3, text: 'Good location, noisy at night.' },
      },
      invalid: {
        summary: 'Invalid: rating 6 and a null text (400)',
        value: { rating: 6, text: null },
      },
    },
  })
  @ApiOkResponse({ type: ReviewDto })
  @ApiErrorResponses(400, 404)
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateReviewDto,
  ): Promise<ReviewDto> {
    return this.reviews.update(user, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles(Role.User)
  @ApiOperation({
    summary: 'HTL-23 Delete my hotel review',
    description:
      "Only the review's author may delete it (403 for anyone else, 404 for an unknown id). The hotel's average rating is recalculated in the same transaction. The reservation can then be reviewed again.",
  })
  @ApiParam({ name: 'id', description: 'Review id' })
  @ApiNoContentResponse({ description: 'Deleted' })
  @ApiErrorResponses(400, 404)
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<void> {
    return this.reviews.remove(user, id);
  }

  @Post(':id/reply')
  @HttpCode(HttpStatus.OK)
  @Roles(Role.HotelModerator)
  @ApiOperation({
    summary: 'HTL-26 Reply to a review of my hotel (bonus)',
    description:
      "The hotel's moderator writes the one public reply to a review (1-1000 characters). Sending it again rewrites the reply and keeps its first date. The reply shows under the review in GET /api/hotels/{id}/reviews; the review itself is not changed. 403 for a moderator of another hotel or a deactivated hotel (ACC-15); 404 for an unknown review or one hidden by an admin (GEN-10).",
  })
  @ApiParam({ name: 'id', description: 'Review id' })
  @ApiBody({
    type: ReplyToReviewDto,
    examples: {
      reply: {
        summary: 'Reply',
        value: {
          text: 'Thank you for staying with us. We hope to see you again.',
        },
      },
      invalid: { summary: 'Invalid: empty text (400)', value: { text: '   ' } },
    },
  })
  @ApiOkResponse({ type: ReviewDto, description: 'The review with its reply' })
  @ApiErrorResponses(400, 404)
  reply(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: ReplyToReviewDto,
  ): Promise<ReviewDto> {
    return this.reviews.reply(user, id, dto);
  }

  @Delete(':id/reply')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles(Role.HotelModerator)
  @ApiOperation({
    summary: 'HTL-26 Remove my reply to a review (bonus)',
    description:
      "The hotel's moderator removes the reply; the review stays. Same 403 and 404 rules as replying.",
  })
  @ApiParam({ name: 'id', description: 'Review id' })
  @ApiNoContentResponse({
    description: 'Removed (also when there was no reply)',
  })
  @ApiErrorResponses(400, 404)
  removeReply(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<void> {
    return this.reviews.removeReply(user, id);
  }
}

/** HTL-24: a hotel's public rating summary and reviews. */
@ApiTags('hotels')
@Controller('hotels')
export class HotelReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Get(':id/reviews')
  @Public()
  @ApiOperation({
    summary: 'HTL-24 Hotel rating summary and reviews, newest first',
    description:
      'Public. The hotel\'s average rating (one decimal, 0 when unrated), its number of ratings, and its reviews newest first, 10 per page (GEN-05): rating, text, author ("Deleted user" once the account is deactivated) and dates. Reviews hidden by an admin (GEN-10) are neither listed nor counted. A deactivated hotel is hidden like an unknown one (404, ACC-15).',
  })
  @ApiParam({ name: 'id', description: 'Hotel id' })
  @ApiExtraModels(PaginatedResponseDto, HotelRatingDto, ReviewDto)
  @ApiOkResponse({
    description: 'The rating summary and one page of reviews',
    schema: {
      allOf: [
        { $ref: getSchemaPath(HotelRatingDto) },
        { $ref: getSchemaPath(PaginatedResponseDto) },
        {
          properties: {
            items: {
              type: 'array',
              items: { $ref: getSchemaPath(ReviewDto) },
            },
          },
        },
      ],
    },
  })
  @ApiErrorResponses(400, 404)
  list(
    @Param('id', ParseObjectIdPipe) id: string,
    @Query() query: PaginationQueryDto,
  ): Promise<HotelReviewsPage> {
    return this.reviews.listForHotel(id, query.page);
  }
}
