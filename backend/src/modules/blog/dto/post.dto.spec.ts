import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreatePostDto } from './post.dto';

const build = (tags: unknown) =>
  plainToInstance(CreatePostDto, { title: 'T', body: 'B', tags });

/** BLG-01: tags arrive as a list (JSON, repeated form fields) or as one string (one form field). */
describe('CreatePostDto tags', () => {
  it('wraps a single multipart tag into a list, lowercased', () => {
    const dto = build('  Egypt ');
    expect(dto.tags).toEqual(['egypt']);
    expect(validateSync(dto)).toHaveLength(0);
  });

  it('treats an empty multipart tags field as no tags', () => {
    expect(build('').tags).toEqual([]);
  });

  it('leaves a list (JSON or repeated fields) as before: trimmed, lowercased, no repeats', () => {
    expect(build(['A', 'a ', 'b']).tags).toEqual(['a', 'b']);
  });

  it('still rejects more than 5 tags and non-string tags', () => {
    expect(
      validateSync(build(['a', 'b', 'c', 'd', 'e', 'f'])),
    ).not.toHaveLength(0);
    expect(validateSync(build(7))).not.toHaveLength(0);
  });
});
