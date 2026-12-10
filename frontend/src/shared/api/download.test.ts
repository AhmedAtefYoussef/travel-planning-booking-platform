import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './errors';
import { downloadFile, filenameFromDisposition } from './download';

describe('downloadFile (ITN-28)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('reads the file name from Content-Disposition', () => {
    expect(
      filenameFromDisposition('attachment; filename="itinerary-nile.pdf"'),
    ).toBe('itinerary-nile.pdf');
    expect(filenameFromDisposition('attachment; filename="../x.pdf"')).toBe(
      '.._x.pdf',
    );
    expect(filenameFromDisposition(null)).toBeNull();
  });

  it('saves the blob under the server file name', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const names: string[] = [];
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        names.push(this.download);
      });
    await downloadFile(
      Promise.resolve({
        data: new Blob(['%PDF-']),
        response: new Response(null, {
          headers: { 'content-disposition': 'attachment; filename="a.pdf"' },
        }),
      }),
      'fallback.pdf',
    );
    expect(click).toHaveBeenCalledOnce();
    expect(names).toEqual(['a.pdf']);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x');
  });

  it('uses the fallback name when the header is missing', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:y');
    URL.revokeObjectURL = vi.fn();
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      names.push(this.download);
    });
    await downloadFile(
      Promise.resolve({ data: new Blob(['x']), response: new Response(null) }),
      'fallback.pdf',
    );
    expect(names).toEqual(['fallback.pdf']);
  });

  it('throws an ApiError for a failed response and for a rejected call', async () => {
    await expect(
      downloadFile(
        Promise.resolve({
          error: {
            statusCode: 404,
            code: 'NOT_FOUND',
            message: 'Itinerary not found',
          },
          response: new Response(null, { status: 404 }),
        }),
        'f.pdf',
      ),
    ).rejects.toBeInstanceOf(ApiError);
    await expect(
      downloadFile(Promise.reject(new TypeError('offline')), 'f.pdf'),
    ).rejects.toBeInstanceOf(ApiError);
  });
});
