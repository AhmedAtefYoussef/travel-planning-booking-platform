import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBody,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiConsumes,
  ApiExtraModels,
  getSchemaPath,
} from '@nestjs/swagger';
import {
  CurrentUser,
  OptionalAuth,
  OptionalUser,
  Public,
  Roles,
} from '../../common/auth/auth.decorators';
import { Role } from '../../common/auth/auth.types';
import type { AuthUser } from '../../common/auth/auth.types';
import {
  type Page,
  PaginationQueryDto,
} from '../../common/pagination/pagination';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import {
  ApiErrorResponses,
  ApiPaginatedResponse,
} from '../../common/swagger/api-responses.decorator';
import { LikeStateDto } from './dto/like.dto';
import {
  AttachItineraryDto,
  CREATE_POST_MULTIPART_SCHEMA,
  CreatePostDto,
  ListPostsQueryDto,
  MAX_MULTIPART_FIELD_BYTES,
  PostDto,
  PostSummaryDto,
  UpdatePostDto,
} from './dto/post.dto';
import { LikesService } from './likes.service';
import { PostsService } from './posts.service';
import { CommentsService } from './comments.service';
import { CommentBodyDto, CommentDto } from './dto/comment.dto';
import {
  UPLOAD_LIMITS,
  type UploadedFileLike,
} from '../../common/contracts/services.contract';
import { ImageFilesInterceptor } from '../uploads';

const POST_ID_PARAM = {
  name: 'id',
  description: 'Post id',
  examples: {
    valid: {
      summary: 'A post id from GET /api/posts',
      value: '6af0f1c2c77901aa9f228700',
    },
    invalid: { summary: 'Invalid: 400 (not an id)', value: 'not-an-id' },
  },
};

const PAGE_QUERY = {
  name: 'page',
  required: false,
  type: Number,
  examples: {
    first: { summary: 'First page', value: 1 },
    invalid: { summary: 'Invalid: 400 (pages start at 1)', value: 0 },
  },
};

/** Blog posts (brief section 6.6). Guests read published posts; registered users write. */
@ApiTags('Blog')
@ApiExtraModels(CreatePostDto)
@Controller('posts')
export class PostsController {
  constructor(
    private readonly posts: PostsService,
    private readonly likes: LikesService,
    private readonly comments: CommentsService,
  ) {}

  @Post()
  @Roles(Role.User)
  @UseInterceptors(
    ImageFilesInterceptor('images', UPLOAD_LIMITS.maxImagesPerEntity, {
      fields: 20,
      fieldSize: MAX_MULTIPART_FIELD_BYTES,
    }),
  )
  @ApiConsumes('application/json', 'multipart/form-data')
  @ApiOperation({
    summary: 'BLG-01 Create a post as a draft or published',
    description:
      'Title (1-150 characters) and body are required; tags are optional (at most 5, 30 characters each; trimmed, lowercased, no repeats). Send JSON, or multipart/form-data with the same fields (repeat "tags" or send one) plus up to 5 JPG or PNG files (5 MB each, GEN-08) in the field "images". Any invalid field or image refuses the whole request with 400 and nothing is created or stored. Images can also be added afterwards (BLG-10). status DRAFT (the default) keeps the post private to its author; PUBLISHED makes it public.',
  })
  @ApiBody({
    schema: {
      oneOf: [
        { $ref: getSchemaPath(CreatePostDto) },
        CREATE_POST_MULTIPART_SCHEMA,
      ],
    },
    examples: {
      published: {
        summary: 'Publish a post with tags',
        value: {
          title: 'Three days in Cairo',
          body: 'We started at the Egyptian Museum, then walked to Khan el-Khalili for dinner.',
          tags: ['Egypt', 'cairo', 'food'],
          status: 'PUBLISHED',
        },
      },
      draft: {
        summary: 'Save a draft',
        value: { title: 'Alexandria notes', body: 'To finish later.' },
      },
      invalid: {
        summary: 'Invalid: empty title, 6 tags, a tag over 30 characters',
        value: {
          title: '',
          body: 'x',
          tags: [
            'a',
            'b',
            'c',
            'd',
            'e',
            'this-tag-is-longer-than-thirty-chars',
          ],
        },
      },
    },
  })
  @ApiCreatedResponse({ type: PostDto })
  @ApiErrorResponses(400)
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreatePostDto,
    @UploadedFiles() files: UploadedFileLike[] | undefined,
  ): Promise<PostDto> {
    return this.posts.create(user, dto, files ?? []);
  }

  @Patch(':id')
  @Roles(Role.User)
  @ApiOperation({
    summary: 'BLG-04 / BLG-08 Author edits their post',
    description:
      'Send any subset of title, body, tags, images and status. tags and images replace the current lists. Publishing a draft for the first time sets publishedAt. Only the author may edit (another user gets 403 for a published post, 404 for a draft).',
  })
  @ApiParam(POST_ID_PARAM)
  @ApiBody({
    type: UpdatePostDto,
    examples: {
      tags: {
        summary: 'Replace the tags (BLG-08)',
        value: { tags: ['egypt', 'nile'] },
      },
      publish: { summary: 'Publish a draft', value: { status: 'PUBLISHED' } },
      invalid: {
        summary: 'Invalid: title cannot be null, unknown status',
        value: { title: null, status: 'ARCHIVED' },
      },
    },
  })
  @ApiOkResponse({ type: PostDto })
  @ApiErrorResponses(400, 404)
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdatePostDto,
  ): Promise<PostDto> {
    return this.posts.update(user, id, dto);
  }

  @Patch(':id/itinerary')
  @Roles(Role.User)
  @ApiOperation({
    summary: 'BLG-13 Attach an itinerary to my post, or detach it',
    description:
      'Send itineraryId, the id of one of your own itineraries (any visibility), or null to detach. The post then shows an itinerary card {id, title, dayCount, countries} in GET /api/posts and GET /api/posts/:id, but readers only see it while the itinerary is public and not hidden; the author always sees it. Deleting the itinerary does not break the post: the card just disappears. Only the author may change it (another user gets 403 for a published post, 404 for a draft). An itinerary that does not exist or is someone else’s is 404.',
  })
  @ApiParam(POST_ID_PARAM)
  @ApiBody({
    type: AttachItineraryDto,
    examples: {
      attach: {
        summary: 'Attach one of my itineraries',
        value: { itineraryId: '6af0f1c2c77901aa9f228799' },
      },
      detach: { summary: 'Detach it', value: { itineraryId: null } },
      invalid: {
        summary: 'Invalid: 400 (not an id, or missing)',
        value: { itineraryId: 'not-an-id' },
      },
    },
  })
  @ApiOkResponse({ type: PostDto })
  @ApiErrorResponses(400, 404)
  attachItinerary(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: AttachItineraryDto,
  ): Promise<PostDto> {
    return this.posts.attachItinerary(user, id, dto);
  }

  @Delete(':id')
  @Roles(Role.User)
  @HttpCode(204)
  @ApiOperation({
    summary: 'BLG-04 Author deletes their post',
    description:
      'Deletes the post with its comments, likes and uploaded images. Only the author may delete it (403 for another user’s published post, 404 for their draft).',
  })
  @ApiParam(POST_ID_PARAM)
  @ApiNoContentResponse({ description: 'Deleted' })
  @ApiErrorResponses(400, 404)
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<void> {
    return this.posts.remove(user, id);
  }

  @Get()
  @OptionalAuth()
  @ApiOperation({
    summary: 'BLG-02 / BLG-09 Browse or search published posts',
    description:
      'Published, non-hidden posts with title, author, date, excerpt, tags, like and comment counts and likedByMe (BLG-06: whether the signed-in caller likes it; false for guests); 10 per page. tag filters by one tag (BLG-08). Without q the newest come first. q searches the title, the tags and the author name ignoring case (BLG-09) and orders results by interaction score (likes + comments) descending, newest first on a tie. No match returns an empty page (total 0): the "no results" state.',
  })
  @ApiQuery({ name: 'tag', required: false, example: 'egypt' })
  @ApiQuery({
    name: 'q',
    required: false,
    examples: {
      keyword: { summary: 'Search for cairo', value: 'cairo' },
      none: { summary: 'No results', value: 'zzzz-no-such-post' },
    },
  })
  @ApiQuery(PAGE_QUERY)
  @ApiPaginatedResponse(PostSummaryDto)
  @ApiErrorResponses(400)
  list(
    @Query() query: ListPostsQueryDto,
    @OptionalUser() viewer: AuthUser | undefined,
  ): Promise<Page<PostSummaryDto>> {
    return this.posts.listPublic(query, viewer);
  }

  /** Declared before GET :id so "mine" is never read as an id. */
  @Get('mine')
  @Roles(Role.User)
  @ApiOperation({
    summary: 'BLG-03 List my posts, drafts included',
    description:
      'The caller’s own posts, newest first, 10 per page, with title, status, date, like count, comment count and likedByMe (BLG-06). Drafts and posts hidden by an admin are included.',
  })
  @ApiQuery(PAGE_QUERY)
  @ApiPaginatedResponse(PostSummaryDto)
  @ApiErrorResponses(400)
  listMine(
    @CurrentUser() user: AuthUser,
    @Query() query: PaginationQueryDto,
  ): Promise<Page<PostSummaryDto>> {
    return this.posts.listMine(user, query.page);
  }

  @Get('mine/:id')
  @Roles(Role.User)
  @ApiOperation({
    summary: 'BLG-03 Open one of my posts, draft included',
    description:
      'The full post for its author, whatever its status. Another user’s draft or hidden post is 404; their published post is 403.',
  })
  @ApiParam(POST_ID_PARAM)
  @ApiOkResponse({ type: PostDto })
  @ApiErrorResponses(400, 404)
  getMine(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<PostDto> {
    return this.posts.getMine(user, id);
  }

  @Get('mine/:id/comments')
  @Roles(Role.User)
  @ApiOperation({
    summary: 'GEN-10 List a post’s comments including my own hidden ones',
    description:
      'The signed-in reader’s view of GET /api/posts/:id/comments: oldest first, 10 per page, plus the caller’s own comments that an admin hid, flagged `hidden: true`. Other people’s hidden comments never appear. The author of a draft or hidden post can list its comments here (as with GET /api/posts/mine/:id); for anyone else a draft or hidden post is 404.',
  })
  @ApiParam(POST_ID_PARAM)
  @ApiQuery(PAGE_QUERY)
  @ApiPaginatedResponse(CommentDto)
  @ApiErrorResponses(400, 404)
  listCommentsAsReader(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Query() query: PaginationQueryDto,
  ): Promise<Page<CommentDto>> {
    return this.comments.listForReader(user, id, query.page);
  }

  @Post(':id/like')
  @Roles(Role.User)
  @HttpCode(200)
  @ApiOperation({
    summary: 'BLG-06 Like a post',
    description:
      'A user likes a published post at most once: a second like is 409 ALREADY_LIKED, even when both arrive at the same time. Returns the new like count and likedByMe: true.',
  })
  @ApiParam(POST_ID_PARAM)
  @ApiOkResponse({ type: LikeStateDto })
  @ApiErrorResponses(400, 404, 409)
  like(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<LikeStateDto> {
    return this.likes.like(user, id);
  }

  @Delete(':id/like')
  @Roles(Role.User)
  @ApiOperation({
    summary: 'BLG-06 Remove my like from a post',
    description:
      'Removes the caller’s like and returns the new like count and likedByMe: false; 404 when the caller had not liked the post.',
  })
  @ApiParam(POST_ID_PARAM)
  @ApiOkResponse({ type: LikeStateDto })
  @ApiErrorResponses(400, 404)
  unlike(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<LikeStateDto> {
    return this.likes.unlike(user, id);
  }

  @Post(':id/images')
  @Roles(Role.User)
  @UseInterceptors(
    ImageFilesInterceptor('images', UPLOAD_LIMITS.maxImagesPerEntity),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'BLG-10 / GEN-08 Upload post images',
    description:
      'Send 1-5 JPG or PNG files in the multipart field "images", each at most 5 MB. A post has at most 5 images in all. The type is read from the file content, so a renamed text file is refused. Any problem refuses the whole batch with 400 and fieldErrors on "images"; nothing is stored. The public URLs (/uploads/posts/<imageId>.jpg|png) are added to images. Only the author may upload.',
  })
  @ApiParam(POST_ID_PARAM)
  @ApiBody({
    description:
      'multipart/form-data with 1-5 files in "images" (JPG or PNG, 5 MB each). Invalid: a 6th image, a file over 5 MB, a PDF or text file.',
    schema: {
      type: 'object',
      required: ['images'],
      properties: {
        images: {
          type: 'array',
          minItems: 1,
          maxItems: UPLOAD_LIMITS.maxImagesPerEntity,
          items: { type: 'string', format: 'binary' },
        },
      },
    },
  })
  @ApiCreatedResponse({
    type: PostDto,
    description: 'The post, with the new /uploads/posts/... URLs in images',
  })
  @ApiErrorResponses(400, 404)
  addImages(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @UploadedFiles() files: UploadedFileLike[] | undefined,
  ): Promise<PostDto> {
    return this.posts.addImages(user, id, files ?? []);
  }

  @Delete(':id/images/:imageId')
  @Roles(Role.User)
  @ApiOperation({
    summary: 'BLG-10 Remove an uploaded post image',
    description:
      'Removes the image from the post and deletes its file. imageId is the UUID in the image URL (/uploads/posts/<imageId>.png); a malformed id is 400, an id this post does not have is 404. Only the author may remove images.',
  })
  @ApiParam(POST_ID_PARAM)
  @ApiParam({
    name: 'imageId',
    description: 'Image id (UUID) from the image URL',
    example: '3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e',
  })
  @ApiOkResponse({ type: PostDto })
  @ApiErrorResponses(400, 404)
  removeImage(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Param('imageId') imageId: string,
  ): Promise<PostDto> {
    return this.posts.removeImage(user, id, imageId);
  }

  @Get(':id')
  @OptionalAuth()
  @ApiOperation({
    summary: 'BLG-02 View a published post',
    description:
      'Title, author, date, body, tags, images, like and comment counts and likedByMe (BLG-06: whether the signed-in caller likes it; false for guests). Comments are listed separately (added by BLG-05). Drafts and hidden posts are 404 here; their author opens them from their own posts (added by BLG-03).',
  })
  @ApiParam(POST_ID_PARAM)
  @ApiOkResponse({ type: PostDto })
  @ApiErrorResponses(400, 404)
  get(
    @Param('id', ParseObjectIdPipe) id: string,
    @OptionalUser() viewer: AuthUser | undefined,
  ): Promise<PostDto> {
    return this.posts.getPublic(id, viewer);
  }

  @Get(':id/comments')
  @Public()
  @ApiOperation({
    summary: 'BLG-05 List the comments of a published post',
    description:
      'Visible comments in chronological order (oldest first), 10 per page. A draft or hidden post is 404.',
  })
  @ApiParam(POST_ID_PARAM)
  @ApiQuery(PAGE_QUERY)
  @ApiPaginatedResponse(CommentDto)
  @ApiErrorResponses(400, 404)
  listComments(
    @Param('id', ParseObjectIdPipe) id: string,
    @Query() query: PaginationQueryDto,
  ): Promise<Page<CommentDto>> {
    return this.comments.list(id, query.page);
  }

  @Post(':id/comments')
  @Roles(Role.User)
  @ApiOperation({
    summary: 'BLG-05 Comment on a published post',
    description:
      'The comment is 1-500 characters after trimming. Only published, non-hidden posts take comments (404 otherwise). The post’s comment count goes up by one.',
  })
  @ApiParam(POST_ID_PARAM)
  @ApiBody({
    type: CommentBodyDto,
    examples: {
      valid: { summary: 'A comment', value: { body: 'Great tips, thanks!' } },
      invalid: {
        summary: 'Invalid: blank comment',
        value: { body: '   ' },
      },
    },
  })
  @ApiCreatedResponse({ type: CommentDto })
  @ApiErrorResponses(400, 404)
  addComment(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: CommentBodyDto,
  ): Promise<CommentDto> {
    return this.comments.add(user, id, dto.body);
  }
}
