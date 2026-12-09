import { expect, test } from '@playwright/test';
import { signIn } from './fixtures';

test.describe('ITN-14 / ITN-18 / ITN-21 itinerary budget through the full stack', () => {
  test('the editor links to the budget, and the public page shows a budget section', async ({
    page,
    request,
    browser,
    baseURL,
  }) => {
    await signIn(request);
    const created = await request.post('/api/itineraries', {
      data: {
        title: 'E2E budget trip',
        countries: ['EG'],
        startDate: '2028-04-01',
        visibility: 'PUBLIC',
      },
    });
    expect(created.ok()).toBe(true);
    const { id } = (await created.json()) as { id: string };
    const day = await request.post(`/api/itineraries/${id}/days`, {
      data: { cityId: 'cairo' },
    });
    expect(day.ok()).toBe(true);

    await signIn(page.request);
    await page.goto(`/itineraries/mine/${id}`);
    await page.getByRole('link', { name: 'Budget' }).click();
    await expect(page).toHaveURL(new RegExp(`/itineraries/mine/${id}/budget`));
    await expect(
      page.getByRole('heading', { name: 'Budget', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'No costs yet' }),
    ).toBeVisible();

    // Guests see the converted budget section, never the raw per-currency totals (ITN-18).
    const guest = await browser.newContext({ baseURL });
    const publicPage = await guest.newPage();
    await publicPage.goto(`/itineraries/${id}`);
    await expect(
      publicPage.getByRole('heading', { name: 'Budget', exact: true }),
    ).toBeVisible();
    await expect(publicPage.getByText('No costs listed')).toHaveCount(0);
    await guest.close();

    await request.delete(`/api/itineraries/${id}`);
  });
});
