import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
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
import { Role, type AuthUser } from '../../common/auth/auth.types';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { ApiErrorResponses } from '../../common/swagger/api-responses.decorator';
import { ReplyDto, ReviewDto } from './dto/review.dto';
import { ReviewRepliesService } from './review-replies.service';

const REPLY_EXAMPLES = {
  reply: {
    summary: 'A reply',
    value: { text: 'Thank you for staying with us, we hope to see you again.' },
  },
  invalid: { summary: 'Invalid: an empty reply (400)', value: { text: '' } },
};

/** HTL-26: the hotel moderator answers a review of their hotel. */
@ApiTags('reviews')
@Controller('reviews')
export class ReviewRepliesController {
  constructor(private readonly replies: ReviewRepliesService) {}

  @Post(':id/reply')
  @Roles(Role.HotelModerator)
  @ApiOperation({
    summary: 'HTL-26 Reply to a review of my hotel',
    description:
      "One reply per review, 1-1000 characters, stored on the review and returned with it by GET /api/hotels/{id}/reviews. Only the moderator assigned to the review's hotel may reply (403 for any other moderator; 404 for an unknown or hidden review, GEN-10). A review that already has a reply is 409 REVIEW_ALREADY_REPLIED (edit it with PATCH). The review's author gets an in-app notification (GEN-01).",
  })
  @ApiParam({ name: 'id', description: 'Review id' })
  @ApiBody({ type: ReplyDto, examples: REPLY_EXAMPLES })
  @ApiCreatedResponse({ type: ReviewDto })
  @ApiErrorResponses(400, 404, 409)
  reply(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: ReplyDto,
  ): Promise<ReviewDto> {
    return this.replies.reply(user, id, dto);
  }

  @Patch(':id/reply')
  @Roles(Role.HotelModerator)
  @ApiOperation({
    summary: "HTL-26 Edit my hotel's reply to a review",
    description:
      'Replaces the text of the existing reply (1-1000 characters); the original reply time is kept. Same access as the reply: 403 for a moderator of another hotel, 404 for an unknown or hidden review or a review without a reply.',
  })
  @ApiParam({ name: 'id', description: 'Review id' })
  @ApiBody({ type: ReplyDto, examples: REPLY_EXAMPLES })
  @ApiOkResponse({ type: ReviewDto })
  @ApiErrorResponses(400, 404)
  edit(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: ReplyDto,
  ): Promise<ReviewDto> {
    return this.replies.editReply(user, id, dto);
  }

  @Delete(':id/reply')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles(Role.HotelModerator)
  @ApiOperation({
    summary: "HTL-26 Delete my hotel's reply to a review",
    description:
      'Removes the reply; the review can then be answered again. Same access as the reply: 403 for a moderator of another hotel, 404 for an unknown or hidden review or a review without a reply.',
  })
  @ApiParam({ name: 'id', description: 'Review id' })
  @ApiNoContentResponse({ description: 'Deleted' })
  @ApiErrorResponses(400, 404)
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<void> {
    return this.replies.removeReply(user, id);
  }
}
