import { expect, test } from '@playwright/test';
import { DEMO } from './fixtures';

test.describe('FLT-11 guest flight search through the full stack', () => {
  test('lists the seeded flight for its route and date', async ({ page }) => {
    const { from, to, date, number } = DEMO.flight;
    await page.goto(`/flights?from=${from}&to=${to}&depart=${date}&adults=1`);
    await expect(page.getByText(number).first()).toBeVisible();
  });
});

test.describe('HTL-11 guest hotel search through the full stack', () => {
  test('lists the seeded hotel for a stay in its city', async ({ page }) => {
    await page.goto(
      '/hotels?city=cairo&checkIn=2028-03-10&checkOut=2028-03-12&guests=2&rooms=1',
    );
    await expect(page.getByText(DEMO.hotel).first()).toBeVisible();
  });
});
