import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import { assertProviderScope } from '../../common/auth/access';
import { ProviderType, type AuthUser } from '../../common/auth/auth.types';
import {
  NOTIFICATIONS_SERVICE,
  NotificationType,
  type NotificationsService,
} from '../../common/contracts';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { runInTransaction } from '../../common/utils/transaction';
import type { ReplyDto, ReviewDto } from './dto/review.dto';
import { ReviewsService, type ReviewRow } from './reviews.service';
import { Review } from './schemas/review.schema';

/**
 * HTL-26: the moderator of a hotel replies to one of its reviews. The reply is embedded on the review
 * (one per review, 1-1000 characters), so it is listed with the review (HTL-24) and disappears with it.
 *
 * Every write names the review's current reply state in its filter, so two moderators replying at the
 * same moment cannot both succeed: the loser gets 409 REVIEW_ALREADY_REPLIED. The reviews' own
 * timestamps are left alone (`timestamps: false`): a reply is not an edit of the review by its author.
 */
@Injectable()
export class ReviewRepliesService {
  constructor(
    @InjectModel(Review.name) private readonly reviews: Model<Review>,
    @InjectConnection() private readonly connection: Connection,
    @Inject(NOTIFICATIONS_SERVICE)
    private readonly notifications: NotificationsService,
    private readonly reviewsService: ReviewsService,
  ) {}

  /** The first reply to a review; the review's author is notified in the same transaction. */
  async reply(
    user: AuthUser,
    reviewId: string,
    dto: ReplyDto,
  ): Promise<ReviewDto> {
    const review = await this.ownHotelReview(user, reviewId);
    const moderatorId = new Types.ObjectId(user.id);
    const updated = await runInTransaction(this.connection, async (session) => {
      const row = await this.reviews
        .findOneAndUpdate(
          {
            _id: review._id,
            isHidden: { $ne: true },
            reply: { $exists: false },
          },
          {
            $set: {
              reply: { text: dto.text, repliedAt: new Date(), moderatorId },
            },
          },
          {
            returnDocument: 'after',
            runValidators: true,
            timestamps: false,
            session,
          },
        )
        .lean<ReviewRow>()
        .exec();
      if (row) {
        await this.notifications.notify(
          {
            userId: review.userId.toHexString(),
            type: NotificationType.ReviewReplied,
            title: 'The hotel replied to your review',
            body: 'The hotel has answered the review you wrote. Open the hotel page to read the reply.',
            link: `/hotels/${review.hotelId.toHexString()}`,
          },
          session,
        );
      }
      return row;
    });
    if (!updated) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.REVIEW_ALREADY_REPLIED,
        'This review already has a reply; edit it with PATCH /api/reviews/{id}/reply',
      );
    }
    return this.reviewsService.present(updated);
  }

  /** The moderator changes the text of the existing reply; repliedAt stays the original instant. */
  async editReply(
    user: AuthUser,
    reviewId: string,
    dto: ReplyDto,
  ): Promise<ReviewDto> {
    const review = await this.ownHotelReview(user, reviewId, true);
    const updated = await this.reviews
      .findOneAndUpdate(
        { _id: review._id, reply: { $exists: true } },
        {
          $set: {
            'reply.text': dto.text,
            'reply.moderatorId': new Types.ObjectId(user.id),
          },
        },
        { returnDocument: 'after', runValidators: true, timestamps: false },
      )
      .lean<ReviewRow>()
      .exec();
    if (!updated) throw replyNotFound();
    return this.reviewsService.present(updated);
  }

  /** The moderator removes the reply; the review can be answered again. */
  async removeReply(user: AuthUser, reviewId: string): Promise<void> {
    const review = await this.ownHotelReview(user, reviewId, true);
    const updated = await this.reviews
      .findOneAndUpdate(
        { _id: review._id, reply: { $exists: true } },
        { $unset: { reply: '' } },
        { timestamps: false },
      )
      .lean()
      .exec();
    if (!updated) throw replyNotFound();
  }

  /**
   * The visible review of the caller's own hotel: 404 for an unknown or hidden (GEN-10) review, 403 when
   * it belongs to another hotel (ACC-11). `mustHaveReply` makes a review without a reply a 404 too.
   */
  private async ownHotelReview(
    user: AuthUser,
    reviewId: string,
    mustHaveReply = false,
  ) {
    const review = Types.ObjectId.isValid(reviewId)
      ? await this.reviews
          .findById(reviewId, { userId: 1, hotelId: 1, isHidden: 1, reply: 1 })
          .lean()
          .exec()
      : null;
    if (!review || review.isHidden) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        'Review not found',
      );
    }
    assertProviderScope(user, ProviderType.Hotel, review.hotelId);
    if (mustHaveReply && !review.reply) throw replyNotFound();
    return review;
  }
}

function replyNotFound(): AppException {
  return new AppException(
    HttpStatus.NOT_FOUND,
    ErrorCode.NOT_FOUND,
    'This review has no reply',
  );
}
