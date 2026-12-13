import { expect, test, type Page } from '@playwright/test';
import { DEMO } from './fixtures';

/**
 * GEN-16 responsive layout: the hotel pages fit phone, tablet and desktop widths without sideways
 * page scrolling, and a bad search explains every mistake at once next to its input.
 */
const WIDTHS = [375, 768, 1280] as const;
const STAY =
  'city=cairo&checkIn=2028-03-10&checkOut=2028-03-12&guests=2&rooms=1';

async function expectNoSidewaysScroll(page: Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
}

test.describe('GEN-16 hotel pages fit every width', () => {
  for (const width of WIDTHS) {
    test(`search, results and details at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });

      await page.goto(`/hotels?${STAY}`);
      await expect(page.getByText(DEMO.hotel).first()).toBeVisible();
      await expectNoSidewaysScroll(page);

      await page
        .getByRole('link', { name: `View ${DEMO.hotel}` })
        .first()
        .click();
      await expect(
        page.getByRole('heading', { level: 1, name: DEMO.hotel }),
      ).toBeVisible();
      await expectNoSidewaysScroll(page);
    });
  }
});

test.describe('GEN-16 input errors on the hotel search', () => {
  test('a past check-in and a backwards check-out are both explained', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 900 });
    await page.goto(
      '/hotels?city=cairo&checkIn=2020-01-10&checkOut=2020-01-01&guests=2&rooms=1',
    );
    // While React streams the page, a hidden server copy of the form (`<div hidden id="S:0">`) can
    // exist next to the client-rendered one for a moment, so look only inside the visible form.
    const form = page.getByRole('form', { name: 'Search hotels' });
    await expect(
      form.getByText('Check-in cannot be in the past'),
    ).toBeVisible();
    await expect(
      form.getByText('Check-out must be after check-in'),
    ).toBeVisible();
    await expect(form.getByLabel(/check-out/i)).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await expectNoSidewaysScroll(page);
  });
});
