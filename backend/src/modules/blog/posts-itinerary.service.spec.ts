import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import { Role } from '../../common/auth/auth.types';
import { PUBLIC_ITINERARIES } from '../../common/contracts/tokens';
import { UsersService } from '../users';
import { PostsService } from './posts.service';
import { Like } from './schemas/like.schema';
import { Post, PostStatus } from './schemas/post.schema';

/** BLG-13: attaching an itinerary and the card readers see, without a database. */
describe('PostsService itinerary attachment (BLG-13)', () => {
  const author = { id: new Types.ObjectId().toHexString(), role: Role.User };
  const postId = new Types.ObjectId();
  const itineraryId = new Types.ObjectId();
  const card = {
    id: itineraryId.toHexString(),
    title: 'Egypt in a week',
    dayCount: 7,
    countries: ['EG'],
  };
  const row = (itinerary: Types.ObjectId | null) => ({
    _id: postId,
    authorId: new Types.ObjectId(author.id),
    title: 't',
    body: 'b',
    tags: [],
    images: [],
    itineraryId: itinerary,
    status: PostStatus.Published,
    publishedAt: new Date(),
    isHidden: false,
    likeCount: 0,
    commentCount: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const lean = jest.fn();
  const findOneAndUpdate = jest.fn();
  const posts = {
    findById: jest.fn(() => ({ lean: () => ({ exec: lean }) })),
    findOneAndUpdate,
  };
  const users = {
    findProfile: jest.fn(() => Promise.resolve({ name: 'Malak' })),
  };
  const itineraries = {
    findOwned: jest.fn(),
    attachments: jest.fn(),
  };
  let service: PostsService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        PostsService,
        { provide: getModelToken(Post.name), useValue: posts },
        {
          provide: getModelToken(Like.name),
          useValue: {
            find: jest.fn(() => ({
              lean: () => ({ exec: () => Promise.resolve([]) }),
            })),
          },
        },
        { provide: UsersService, useValue: users },
        { provide: PUBLIC_ITINERARIES, useValue: itineraries },
      ],
    })
      .useMocker(() => ({}))
      .compile();
    service = moduleRef.get(PostsService);
  });
  beforeEach(() => {
    jest.clearAllMocks();
    lean.mockResolvedValue(row(null));
    findOneAndUpdate.mockReturnValue({
      exec: () => Promise.resolve(row(itineraryId)),
    });
    itineraries.attachments.mockResolvedValue(new Map([[card.id, card]]));
  });

  it('BLG-13 stores the id of an itinerary the author owns and returns the card', async () => {
    itineraries.findOwned.mockResolvedValueOnce(card);
    const post = await service.attachItinerary(author, postId.toHexString(), {
      itineraryId: card.id,
    });
    expect(itineraries.findOwned).toHaveBeenCalledWith(author.id, card.id);
    expect(findOneAndUpdate).toHaveBeenCalledWith(
      { _id: postId.toHexString(), authorId: new Types.ObjectId(author.id) },
      { $set: { itineraryId } },
      expect.objectContaining({ runValidators: true }),
    );
    expect(post.itinerary).toEqual(card);
    // The author sees the card whatever the itinerary's visibility.
    expect(itineraries.attachments).toHaveBeenCalledWith([card.id], {
      publicOnly: false,
    });
  });

  it('BLG-13 refuses an itinerary the author does not own with 404 and saves nothing', async () => {
    itineraries.findOwned.mockResolvedValueOnce(null);
    await expect(
      service.attachItinerary(author, postId.toHexString(), {
        itineraryId: card.id,
      }),
    ).rejects.toMatchObject({ status: 404 });
    expect(findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('BLG-13 null detaches without looking an itinerary up', async () => {
    findOneAndUpdate.mockReturnValueOnce({
      exec: () => Promise.resolve(row(null)),
    });
    const post = await service.attachItinerary(author, postId.toHexString(), {
      itineraryId: null,
    });
    expect(itineraries.findOwned).not.toHaveBeenCalled();
    expect(findOneAndUpdate).toHaveBeenCalledWith(
      expect.anything(),
      { $set: { itineraryId: null } },
      expect.anything(),
    );
    expect(post.itinerary).toBeNull();
    expect(itineraries.attachments).not.toHaveBeenCalled();
  });

  it('BLG-13 another user is 403 for a published post and 404 for a draft', async () => {
    const stranger = {
      id: new Types.ObjectId().toHexString(),
      role: Role.User,
    };
    await expect(
      service.attachItinerary(stranger, postId.toHexString(), {
        itineraryId: null,
      }),
    ).rejects.toMatchObject({ status: 403 });
    lean.mockResolvedValueOnce({ ...row(null), status: PostStatus.Draft });
    await expect(
      service.attachItinerary(stranger, postId.toHexString(), {
        itineraryId: null,
      }),
    ).rejects.toMatchObject({ status: 404 });
  });
});
