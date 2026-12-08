import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import { Role } from '../../common/auth/auth.types';
import { UPLOADS_SERVICE } from '../../common/contracts/tokens';
import { UsersService } from '../users';
import type { CreatePostDto } from './dto/post.dto';
import { PostsService } from './posts.service';
import { Like } from './schemas/like.schema';
import { Post, PostStatus } from './schemas/post.schema';

/** BLG-01: what PostsService.create stores and returns, without a database. */
describe('PostsService.create (BLG-01)', () => {
  const author = { id: new Types.ObjectId().toHexString(), role: Role.User };
  let created: Record<string, unknown> | undefined;
  const posts = {
    create: jest.fn((doc: Record<string, unknown>) => {
      created = doc;
      return Promise.resolve({
        _id: new Types.ObjectId(),
        images: [],
        isHidden: false,
        likeCount: 0,
        commentCount: 0,
        createdAt: new Date('2026-11-17T10:00:00Z'),
        updatedAt: new Date('2026-11-17T10:00:00Z'),
        ...doc,
      });
    }),
  };
  const users = {
    findProfile: jest.fn((id: string) =>
      Promise.resolve(id === author.id ? { name: 'Malak' } : null),
    ),
  };
  const uploads = {
    saveImages: jest.fn(),
    deleteImage: jest.fn(() => Promise.resolve()),
  };
  let service: PostsService;

  beforeAll(async () => {
    // Any other dependency the service grows (models, uploads) is auto-mocked and unused by create.
    const moduleRef = await Test.createTestingModule({
      providers: [
        PostsService,
        { provide: getModelToken(Post.name), useValue: posts },
        { provide: UsersService, useValue: users },
        { provide: UPLOADS_SERVICE, useValue: uploads },
      ],
    })
      .useMocker(() => ({}))
      .compile();
    service = moduleRef.get(PostsService);
  });
  const dto = (extra: Partial<CreatePostDto> = {}): CreatePostDto => ({
    title: 'Three days in Cairo',
    body: 'Museum, then Khan el-Khalili.',
    ...extra,
  });

  beforeEach(() => {
    created = undefined;
    jest.clearAllMocks();
  });

  it('saves a draft with no publishedAt when no status is sent', async () => {
    const post = await service.create(author, dto());
    expect(created).toMatchObject({
      status: PostStatus.Draft,
      publishedAt: null,
      tags: [],
    });
    expect(created?.authorId).toEqual(new Types.ObjectId(author.id));
    expect(post).toMatchObject({
      status: PostStatus.Draft,
      publishedAt: null,
      author: { id: author.id, name: 'Malak' },
    });
  });

  it('stamps publishedAt when the post is published', async () => {
    const before = Date.now();
    const post = await service.create(
      author,
      dto({ status: PostStatus.Published, tags: ['egypt'] }),
    );
    const stamped = created?.publishedAt as Date;
    expect(stamped).toBeInstanceOf(Date);
    expect(stamped.getTime()).toBeGreaterThanOrEqual(before);
    expect(post).toMatchObject({
      status: PostStatus.Published,
      tags: ['egypt'],
    });
  });

  it('stores no images and touches no storage when none are sent (JSON create)', async () => {
    await service.create(author, dto());
    expect(created).toMatchObject({ images: [] });
    expect(uploads.saveImages).not.toHaveBeenCalled();
  });

  it('stores the files first and keeps their URLs in upload order (GEN-08)', async () => {
    uploads.saveImages.mockResolvedValueOnce([
      { imageId: 'a', url: '/uploads/posts/a.png' },
      { imageId: 'b', url: '/uploads/posts/b.png' },
    ]);
    const files = [{ buffer: Buffer.alloc(1) }, { buffer: Buffer.alloc(1) }];
    const post = await service.create(author, dto(), files as never);
    expect(uploads.saveImages).toHaveBeenCalledWith(
      files,
      expect.objectContaining({ entityType: 'POST', existingCount: 0 }),
    );
    expect(created?.images).toEqual([
      '/uploads/posts/a.png',
      '/uploads/posts/b.png',
    ]);
    expect(post.images).toEqual(created?.images);
  });

  it('creates no post when an image is refused', async () => {
    uploads.saveImages.mockRejectedValueOnce(new Error('bad image'));
    await expect(
      service.create(author, dto(), [{ buffer: Buffer.alloc(1) }] as never),
    ).rejects.toThrow('bad image');
    expect(posts.create).not.toHaveBeenCalled();
  });

  it('deletes the stored files when saving the post fails', async () => {
    uploads.saveImages.mockResolvedValueOnce([
      { imageId: 'a', url: '/uploads/posts/a.png' },
    ]);
    posts.create.mockRejectedValueOnce(new Error('db down'));
    await expect(
      service.create(author, dto(), [{ buffer: Buffer.alloc(1) }] as never),
    ).rejects.toThrow('db down');
    expect(uploads.deleteImage).toHaveBeenCalledWith('/uploads/posts/a.png');
  });

  it('shows "Deleted user" when the author account no longer exists', async () => {
    const ghost = { id: new Types.ObjectId().toHexString(), role: Role.User };
    const post = await service.create(ghost, dto());
    expect(post.author).toEqual({ id: ghost.id, name: 'Deleted user' });
  });

  it('shows "Deleted user" for a deactivated author (ACC-12)', async () => {
    users.findProfile.mockResolvedValueOnce({
      name: 'Malak',
      status: 'DEACTIVATED',
    } as never);
    const post = await service.create(author, dto());
    expect(post.author).toEqual({ id: author.id, name: 'Deleted user' });
  });
});

/** BLG-06: likedByMe for a page costs one batched query, and none for a guest. */
describe('PostsService.likedBy (BLG-06)', () => {
  const viewer = new Types.ObjectId();
  const ids = [
    new Types.ObjectId(),
    new Types.ObjectId(),
    new Types.ObjectId(),
  ];
  const exec = jest.fn();
  const lean = jest.fn(() => ({ exec }));
  const find = jest.fn(() => ({ lean }));
  let service: PostsService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        PostsService,
        { provide: getModelToken(Like.name), useValue: { find } },
      ],
    })
      .useMocker(() => ({}))
      .compile();
    service = moduleRef.get(PostsService);
  });
  beforeEach(() => jest.clearAllMocks());

  it('asks for the whole page in ONE find on userId and postId $in', async () => {
    exec.mockResolvedValueOnce([{ postId: ids[0] }, { postId: ids[2] }]);
    const liked = await service.likedBy(viewer.toHexString(), ids);
    expect(find).toHaveBeenCalledTimes(1);
    expect(find).toHaveBeenCalledWith(
      { userId: viewer, postId: { $in: ids } },
      { postId: 1 },
    );
    expect([...liked].sort()).toEqual(
      [ids[0].toHexString(), ids[2].toHexString()].sort(),
    );
  });

  it('runs no query for a guest or an empty page', async () => {
    expect((await service.likedBy(undefined, ids)).size).toBe(0);
    expect((await service.likedBy(viewer.toHexString(), [])).size).toBe(0);
    expect(find).not.toHaveBeenCalled();
  });
});
