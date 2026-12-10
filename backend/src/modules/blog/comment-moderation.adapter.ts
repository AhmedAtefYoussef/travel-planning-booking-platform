import { Inject, Injectable, OnModuleInit, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import {
  CONTENT_MODERATION,
  ModeratableContentType,
  type ContentModeration,
  type ModeratableContent,
  type ModeratableContentAdapter,
  type ModeratableContentView,
  type RemovedContent,
} from '../../common/contracts';
import { Comment } from './schemas/comment.schema';
import { Post, PostStatus } from './schemas/post.schema';

/** Nothing to clean up after the commit: a comment owns no files. */
const NOTHING_AFTER_COMMIT: RemovedContent = {
  afterCommit: () => Promise.resolve(),
};

/**
 * Blog comments as moderatable content (GEN-09 reports, GEN-10 hide/delete). A comment is public only
 * while its post is: a PUBLISHED post that no admin has hidden (BLG-02, GEN-10). The post's comment
 * count (and BLG-09 interaction score) counts visible comments only: hiding lowers it, unhiding
 * restores it, and deleting lowers it unless the comment was already hidden, in the same transaction.
 */
@Injectable()
export class CommentModerationAdapter
  implements ModeratableContentAdapter, OnModuleInit
{
  readonly type = ModeratableContentType.Comment;

  constructor(
    @InjectModel(Comment.name) private readonly comments: Model<Comment>,
    @InjectModel(Post.name) private readonly posts: Model<Post>,
    @Optional()
    @Inject(CONTENT_MODERATION)
    private readonly moderation?: ContentModeration,
  ) {}

  onModuleInit(): void {
    this.moderation?.register(this);
  }

  async find(
    id: string,
    session?: ClientSession,
  ): Promise<ModeratableContent | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    const comment = await this.comments
      .findById(id, { authorId: 1, postId: 1, isHidden: 1 })
      .session(session ?? null)
      .lean()
      .exec();
    if (!comment) return null;
    const post = await this.posts
      .findById(comment.postId, { status: 1, isHidden: 1 })
      .session(session ?? null)
      .lean()
      .exec();
    return {
      id: comment._id.toHexString(),
      authorId: comment.authorId.toHexString(),
      isHidden: comment.isHidden === true,
      isPublic: post?.status === PostStatus.Published && post.isHidden !== true,
    };
  }

  async view(id: string): Promise<ModeratableContentView | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    const comment = await this.comments
      .findById(id, {
        authorId: 1,
        body: 1,
        isHidden: 1,
        createdAt: 1,
        updatedAt: 1,
      })
      .lean()
      .exec();
    if (!comment) return null;
    return {
      id: comment._id.toHexString(),
      authorId: comment.authorId.toHexString(),
      isHidden: comment.isHidden === true,
      createdAt: comment.createdAt,
      updatedAt: comment.updatedAt,
      text: comment.body,
    };
  }

  async setHidden(
    id: string,
    hidden: boolean,
    session: ClientSession,
  ): Promise<boolean> {
    if (!Types.ObjectId.isValid(id)) return false;
    const comment = await this.comments
      .findOneAndUpdate(
        { _id: id, isHidden: hidden ? { $ne: true } : true },
        { $set: { isHidden: hidden } },
        { session, projection: { postId: 1 } },
      )
      .lean()
      .exec();
    if (!comment) return false;
    // A hidden comment is not listed, so it leaves the post's counts too (and comes back on unhide).
    const step = hidden ? -1 : 1;
    await this.posts
      .updateOne(
        {
          _id: comment.postId,
          ...(hidden ? { commentCount: { $gte: 1 } } : {}),
        },
        { $inc: { commentCount: step, interactionScore: step } },
        { session, runValidators: true },
      )
      .exec();
    return true;
  }

  /** Deletes the comment and lowers its post's comment count (BLG-05 counters). */
  async remove(
    id: string,
    session: ClientSession,
  ): Promise<RemovedContent | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    const comment = await this.comments
      .findOneAndDelete(
        { _id: id },
        { session, projection: { postId: 1, isHidden: 1 } },
      )
      .lean()
      .exec();
    if (!comment) return null;
    // A hidden comment already left the count when it was hidden.
    if (comment.isHidden === true) return NOTHING_AFTER_COMMIT;
    await this.posts
      .updateOne(
        { _id: comment.postId, commentCount: { $gte: 1 } },
        { $inc: { commentCount: -1, interactionScore: -1 } },
        { session, runValidators: true },
      )
      .exec();
    return NOTHING_AFTER_COMMIT;
  }
}
