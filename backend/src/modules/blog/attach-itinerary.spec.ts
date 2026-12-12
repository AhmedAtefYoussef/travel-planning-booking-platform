import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import { Role } from '../../common/auth/auth.types';
import { PUBLIC_ITINERARIES } from '../../common/contracts/tokens';
import { ValidationFailedException } from '../../common/errors/app.exception';
import { UsersService } from '../users';
import { PostsService } from './posts.service';
import { Post, PostStatus } from './schemas/post.schema';

/** BLG-13 (bonus): attaching an itinerary to a post, without a database. */
describe('PostsService.attachItinerary (BLG-13)', () => {
  const author = { id: new Types.ObjectId().toHexString(), role: Role.User };
  const postId = new Types.ObjectId();
  const mine = new Types.ObjectId().toHexString(); // public
  const minePrivate = new Types.ObjectId().toHexString();
  const theirs = new Types.ObjectId().toHexString();
  const stored = {
    _id: postId,
    authorId: new Types.ObjectId(author.id),
    title: 'Three days in Cairo',
    body: 'Museum, then Khan el-Khalili.',
    tags: [],
    images: [],
    status: PostStatus.Published,
    isHidden: false,
    likeCount: 0,
    commentCount: 0,
    publishedAt: new Date('2026-12-01T10:00:00Z'),
    createdAt: new Date('2026-12-01T10:00:00Z'),
    updatedAt: new Date('2026-12-01T10:00:00Z'),
  };
  let saved: Record<string, unknown> | undefined;
  const posts = {
    findById: jest.fn(() => ({
      lean: () => ({ exec: () => Promise.resolve(stored) }),
    })),
    findOneAndUpdate: jest.fn(
      (_filter: unknown, update: { $set: Record<string, unknown> }) => {
        saved = update.$set;
        return { exec: () => Promise.resolve({ ...stored, ...update.$set }) };
      },
    ),
  };
  // Stands in for the itineraries module: only `mine` is the author's and public.
  const itineraries = {
    publicOfOwner: jest.fn((itineraryId: string, ownerId: string) =>
      Promise.resolve(
        itineraryId === mine && ownerId === author.id
          ? { id: mine, title: 'Four days in Cairo' }
          : null,
      ),
    ),
    ofAuthor: jest.fn(),
  };
  let service: PostsService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        PostsService,
        { provide: getModelToken(Post.name), useValue: posts },
        {
          provide: UsersService,
          useValue: { findProfile: () => Promise.resolve({ name: 'Joudy' }) },
        },
        { provide: PUBLIC_ITINERARIES, useValue: itineraries },
      ],
    })
      .useMocker(() => ({
        find: () => ({ lean: () => ({ exec: () => Promise.resolve([]) }) }),
      }))
      .compile();
    service = moduleRef.get(PostsService);
  });

  beforeEach(() => {
    saved = undefined;
    posts.findOneAndUpdate.mockClear();
  });

  it("attaches one of the author's public itineraries and returns it on the post", async () => {
    const post = await service.attachItinerary(
      author,
      postId.toHexString(),
      mine,
    );
    expect(itineraries.publicOfOwner).toHaveBeenCalledWith(mine, author.id);
    expect(String(saved?.itineraryId)).toBe(mine);
    expect(post.itinerary).toEqual({ id: mine, title: 'Four days in Cairo' });
  });

  it("refuses the author's own private itinerary, so readers never get a link they cannot open", async () => {
    await expect(
      service.attachItinerary(author, postId.toHexString(), minePrivate),
    ).rejects.toBeInstanceOf(ValidationFailedException);
    expect(posts.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it("refuses someone else's itinerary with 400 on itineraryId and saves nothing", async () => {
    await expect(
      service.attachItinerary(author, postId.toHexString(), theirs),
    ).rejects.toBeInstanceOf(ValidationFailedException);
    expect(posts.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('detaches with null without looking up an itinerary', async () => {
    itineraries.publicOfOwner.mockClear();
    const post = await service.attachItinerary(
      author,
      postId.toHexString(),
      null,
    );
    expect(itineraries.publicOfOwner).not.toHaveBeenCalled();
    expect(saved).toEqual({ itineraryId: null });
    expect(post.itinerary).toBeNull();
  });

  it('drops an attached itinerary from the post once it is no longer public', async () => {
    posts.findOneAndUpdate.mockImplementationOnce(
      (_filter: unknown, update: { $set: Record<string, unknown> }) => {
        saved = update.$set;
        // Stored link to an itinerary the author has since made private.
        return {
          exec: () =>
            Promise.resolve({
              ...stored,
              itineraryId: new Types.ObjectId(minePrivate),
            }),
        };
      },
    );
    const post = await service.attachItinerary(
      author,
      postId.toHexString(),
      null,
    );
    expect(post.itinerary).toBeNull();
  });
});
