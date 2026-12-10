import { Types } from 'mongoose';
import {
  ProviderType,
  Role,
  type AuthUser,
} from '../../common/auth/auth.types';
import { NotificationType } from '../../common/contracts';
import { ReviewRepliesService } from './review-replies.service';

const HOTEL = new Types.ObjectId();
const AUTHOR = new Types.ObjectId();
const MOD = new Types.ObjectId();
const REVIEW = new Types.ObjectId();

const moderator = (hotel = HOTEL): AuthUser => ({
  id: MOD.toHexString(),
  role: Role.HotelModerator,
  assignedProvider: {
    type: ProviderType.Hotel,
    providerId: hotel.toHexString(),
  },
});

const exec = <T>(value: T) => ({ exec: () => Promise.resolve(value) });
const REPLIED_AT = new Date('2027-11-02T09:00:00Z');

const row = (over: object = {}) => ({
  _id: REVIEW,
  hotelId: HOTEL,
  reservationId: new Types.ObjectId(),
  userId: AUTHOR,
  rating: 4,
  text: 'Nice',
  createdAt: new Date('2027-11-01T08:00:00Z'),
  updatedAt: new Date('2027-11-01T08:00:00Z'),
  ...over,
});

const withReply = (text = 'Thanks!') =>
  row({ reply: { text, repliedAt: REPLIED_AT, moderatorId: MOD } });

function setup(opts: { stored?: object | null; updated?: object | null } = {}) {
  const connection = {
    startSession: jest.fn(() =>
      Promise.resolve({
        withTransaction: jest.fn((fn: () => Promise<void>) => fn()),
        endSession: jest.fn(),
      }),
    ),
  };
  const stored = opts.stored === undefined ? row() : opts.stored;
  const reviews = {
    findById: jest.fn(() => ({ lean: () => exec(stored) })),
    findOneAndUpdate: jest.fn(() => ({
      lean: () => exec(opts.updated === undefined ? withReply() : opts.updated),
    })),
  };
  const notifications = { notify: jest.fn(() => Promise.resolve()) };
  // ReviewsService.present adds the author's name; only the reply matters here.
  const reviewsService = {
    present: jest.fn(
      (r: {
        reply?: { text: string; repliedAt: Date; moderatorId: Types.ObjectId };
      }) =>
        Promise.resolve({
          reply: r.reply
            ? { ...r.reply, moderatorId: r.reply.moderatorId.toHexString() }
            : null,
        }),
    ),
  };
  const service = new ReviewRepliesService(
    reviews as never,
    connection as never,
    notifications as never,
    reviewsService as never,
  );
  return { service, reviews, notifications };
}

describe('ReviewRepliesService (HTL-26)', () => {
  it('HTL-26 stores one reply on a review that has none and notifies the author in the same transaction', async () => {
    const { service, reviews, notifications } = setup();
    const out = await service.reply(moderator(), REVIEW.toHexString(), {
      text: 'Thanks!',
    });
    const [filter, update, options] = reviews.findOneAndUpdate.mock
      .calls[0] as unknown as [
      object,
      { $set: { reply: { text: string; moderatorId: Types.ObjectId } } },
      { timestamps: boolean; runValidators: boolean },
    ];
    // Only a review without a reply matches, so two concurrent replies cannot both win.
    expect(filter).toEqual({
      _id: REVIEW,
      isHidden: { $ne: true },
      reply: { $exists: false },
    });
    expect(update.$set.reply).toMatchObject({
      text: 'Thanks!',
      moderatorId: MOD,
    });
    expect(options).toMatchObject({ timestamps: false, runValidators: true });
    expect(notifications.notify).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: AUTHOR.toHexString(),
        type: NotificationType.ReviewReplied,
        link: `/hotels/${HOTEL.toHexString()}`,
      }),
      expect.anything(),
    );
    expect(out.reply).toEqual({
      text: 'Thanks!',
      repliedAt: REPLIED_AT,
      moderatorId: MOD.toHexString(),
    });
  });

  it('HTL-26 answers 404 for an unknown or hidden review and 403 for another hotel', async () => {
    await expect(
      setup({ stored: null }).service.reply(moderator(), REVIEW.toHexString(), {
        text: 'x',
      }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      setup({ stored: row({ isHidden: true }) }).service.reply(
        moderator(),
        REVIEW.toHexString(),
        { text: 'x' },
      ),
    ).rejects.toMatchObject({ status: 404 });
    const other = setup();
    await expect(
      other.service.reply(
        moderator(new Types.ObjectId()),
        REVIEW.toHexString(),
        { text: 'x' },
      ),
    ).rejects.toMatchObject({ status: 403 });
    expect(other.reviews.findOneAndUpdate).not.toHaveBeenCalled();
    expect(other.notifications.notify).not.toHaveBeenCalled();
  });

  it('HTL-26 answers 409 REVIEW_ALREADY_REPLIED when a reply exists and sends no notification', async () => {
    const { service, notifications } = setup({
      stored: withReply(),
      updated: null,
    });
    await expect(
      service.reply(moderator(), REVIEW.toHexString(), { text: 'Again' }),
    ).rejects.toMatchObject({
      status: 409,
      response: expect.objectContaining({ code: 'REVIEW_ALREADY_REPLIED' }),
    });
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it('HTL-26 edits only the text of an existing reply and keeps repliedAt', async () => {
    const { service, reviews, notifications } = setup({
      stored: withReply(),
      updated: withReply('Edited'),
    });
    const out = await service.editReply(moderator(), REVIEW.toHexString(), {
      text: 'Edited',
    });
    const [filter, update] = reviews.findOneAndUpdate.mock
      .calls[0] as unknown as [object, { $set: object }];
    expect(filter).toMatchObject({ _id: REVIEW, reply: { $exists: true } });
    expect(update.$set).toEqual({
      'reply.text': 'Edited',
      'reply.moderatorId': MOD,
    });
    expect(out.reply?.text).toBe('Edited');
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it('HTL-26 edit or delete without a reply is 404, and another hotel is 403', async () => {
    await expect(
      setup().service.editReply(moderator(), REVIEW.toHexString(), {
        text: 'x',
      }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      setup().service.removeReply(moderator(), REVIEW.toHexString()),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      setup({ stored: withReply() }).service.editReply(
        moderator(new Types.ObjectId()),
        REVIEW.toHexString(),
        { text: 'x' },
      ),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      setup({ stored: withReply() }).service.removeReply(
        moderator(new Types.ObjectId()),
        REVIEW.toHexString(),
      ),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('HTL-26 removes the reply with $unset', async () => {
    const { service, reviews } = setup({ stored: withReply() });
    await service.removeReply(moderator(), REVIEW.toHexString());
    const [filter, update] = reviews.findOneAndUpdate.mock
      .calls[0] as unknown as [object, object];
    expect(filter).toMatchObject({ _id: REVIEW });
    expect(update).toEqual({ $unset: { reply: '' } });
  });
});
