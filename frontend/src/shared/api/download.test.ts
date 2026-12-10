import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
} from 'vitest';
import { downloadFile, fileNameFrom } from './download';
import { isApiError } from './errors';

describe('FLT-23 / FLT-29 fileNameFrom', () => {
  it('reads quoted, bare and RFC 5987 file names', () => {
    expect(fileNameFrom('attachment; filename="e-ticket-AB12.pdf"')).toBe(
      'e-ticket-AB12.pdf',
    );
    expect(fileNameFrom('attachment; filename=passengers.csv')).toBe(
      'passengers.csv',
    );
    expect(fileNameFrom("attachment; filename*=UTF-8''caf%C3%A9.csv")).toBe(
      'café.csv',
    );
    expect(fileNameFrom(null)).toBeNull();
    expect(fileNameFrom('inline')).toBeNull();
  });
});

describe('FLT-23 / FLT-29 downloadFile', () => {
  let click: Mock<() => void>;
  let names: string[];

  beforeEach(() => {
    names = [];
    click = vi.fn<() => void>();
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      names.push(this.download);
      click();
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it('saves the blob under the server file name', async () => {
    const response = new Response('pdf', {
      status: 200,
      headers: {
        'content-disposition': 'attachment; filename="e-ticket-X.pdf"',
      },
    });
    await downloadFile(
      Promise.resolve({ data: new Blob(['pdf']), response }),
      'e-ticket.pdf',
    );
    expect(click).toHaveBeenCalledOnce();
    expect(names).toEqual(['e-ticket-X.pdf']);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x');
  });

  it('falls back to the given name without a Content-Disposition', async () => {
    await downloadFile(
      Promise.resolve({
        data: new Blob(['a,b']),
        response: new Response('a,b', { status: 200 }),
      }),
      'passengers.csv',
    );
    expect(names).toEqual(['passengers.csv']);
  });

  it('throws an ApiError, saving nothing, when the API refuses', async () => {
    const response = new Response(null, { status: 401 });
    const error = await downloadFile(
      Promise.resolve({
        error: { code: 'UNAUTHENTICATED', message: 'Session expired' },
        response,
      }),
      'x.pdf',
    ).catch((e: unknown) => e);
    expect(isApiError(error)).toBe(true);
    expect(click).not.toHaveBeenCalled();
  });

  it('throws a network ApiError when the request itself fails', async () => {
    const error = await downloadFile(
      Promise.reject(new TypeError('offline')),
      'x.pdf',
    ).catch((e: unknown) => e);
    expect(isApiError(error) && error.code).toBe('NETWORK_ERROR');
  });
});
