import { expect, test } from '@playwright/test';
import { DEMO } from './fixtures';

const STAY = 'checkIn=2028-03-10&checkOut=2028-03-12&guests=2&rooms=1';

test.describe('HTL-02 / HTL-15 / HTL-16 hotel page and room picker through the full stack', () => {
  test('titles the page with the hotel, lists free rooms and carries the picked rooms to checkout', async ({
    page,
  }) => {
    await page.goto(`/hotels?city=cairo&${STAY}`);
    await page
      .getByRole('link', { name: new RegExp(DEMO.hotel) })
      .first()
      .click();
    await expect(page).toHaveURL(/\/hotels\/[a-f0-9]{24}/);
    await expect(page).toHaveTitle(new RegExp(DEMO.hotel));
    await expect(page.getByText('Rooms and booking coming soon')).toHaveCount(
      0,
    );

    // The search that led here keeps its dates, so the free rooms show without asking again.
    const first = page.getByRole('checkbox', { name: /Choose room/ }).first();
    await expect(first).toBeVisible();
    await first.check();
    const next = page.getByRole('link', { name: 'Continue to checkout' });
    await expect(next).toBeVisible();
    const href = (await next.getAttribute('href')) ?? '';
    const url = new URL(href, 'http://localhost');
    expect(url.pathname).toBe('/checkout/hotel');
    expect(url.searchParams.get('checkIn')).toBe('2028-03-10');
    expect(url.searchParams.get('checkOut')).toBe('2028-03-12');
    expect(url.searchParams.getAll('rooms')).toHaveLength(1);
    expect(url.searchParams.get('rooms')).toMatch(/^[a-f0-9]{24}:[1-9]\d*$/);
  });
});
