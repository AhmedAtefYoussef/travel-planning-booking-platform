import { expect, test } from '@playwright/test';
import { DEMO, signIn } from './fixtures';

const UNKNOWN_ID = '0123456789abcdef01234567';

test.describe('FLT-17 HTL-02 unknown detail pages answer 404', () => {
  for (const path of [
    `/flights/${UNKNOWN_ID}`,
    '/flights/not-an-id',
    `/hotels/${UNKNOWN_ID}`,
    '/hotels/not-an-id',
  ]) {
    test(`${path} is a real 404 with the not-found page`, async ({ page }) => {
      const res = await page.goto(path);
      expect(res?.status()).toBe(404);
      await expect(
        page.getByRole('heading', { name: 'Page not found' }),
      ).toBeVisible();
    });
  }

  test('an existing flight still renders with 200', async ({ page }) => {
    const { from, to, date, number } = DEMO.flight;
    await page.goto(`/flights?from=${from}&to=${to}&depart=${date}&adults=1`);
    await expect(page.getByText(number).first()).toBeVisible();
    const link = page.locator('a[href^="/flights/"]').first();
    const res = await page.goto((await link.getAttribute('href'))!);
    expect(res?.status()).toBe(200);
    await expect(page.getByText(number).first()).toBeVisible();
  });
});

test.describe('ACC-11 a booking that is not the visitor’s answers 404', () => {
  for (const kind of ['flights', 'hotels']) {
    test(`/bookings/${kind}/<unknown id> is a real 404`, async ({ page }) => {
      await signIn(page.request);
      const res = await page.goto(`/bookings/${kind}/${UNKNOWN_ID}`);
      expect(res?.status()).toBe(404);
      await expect(
        page.getByRole('heading', { name: 'Page not found' }),
      ).toBeVisible();
    });
  }
});

test.describe('GEN-08 oversized uploads', () => {
  test('a body above the proxy limit gets a 413 in the API error shape', async ({
    request,
  }) => {
    const res = await request.post(`/api/posts/${UNKNOWN_ID}/images`, {
      multipart: {
        images: {
          name: 'big.png',
          mimeType: 'image/png',
          buffer: Buffer.alloc(27 * 1024 * 1024),
        },
      },
    });
    expect(res.status()).toBe(413);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toMatchObject({
      statusCode: 413,
      code: 'PAYLOAD_TOO_LARGE',
    });
    expect(typeof body.message).toBe('string');
    expect(Array.isArray(body.fieldErrors)).toBe(true);
  });
});
