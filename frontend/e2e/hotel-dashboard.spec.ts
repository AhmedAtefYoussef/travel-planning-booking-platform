import { expect, test } from '@playwright/test';
import { DEMO, signIn } from './fixtures';

const MODERATOR = {
  email: 'demo.hotel@example.com',
  password: 'E2e-Demo-Pass1',
};

const dayFromNow = (n: number) =>
  new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

test.describe('HTL-03 to HTL-06 hotel moderator manages a room through the full stack', () => {
  test('adds a room with dates, changes the range, removes it and deletes the room', async ({
    page,
  }) => {
    await signIn(page.request, MODERATOR);
    const number = `E2E-${Date.now() % 1_000_000}`;

    await page.goto('/moderator/hotel/rooms/new');
    await page.getByLabel('Room number or name').fill(number);
    await page.getByLabel('Type').fill('Double');
    await page.getByLabel(/Price per night/).fill('95.50');
    await page.getByRole('button', { name: 'Add room' }).click();
    await expect(
      page.getByRole('heading', { name: `Room ${number}` }),
    ).toBeVisible();

    // HTL-04: a new room has no bookable dates; add one range.
    await expect(page.getByText(/No bookable dates yet/)).toBeVisible();
    const from = dayFromNow(10);
    const to = dayFromNow(20);
    await page.locator('[name="add-from"]').fill(from);
    await page.locator('[name="add-to"]').fill(to);
    await page.getByRole('button', { name: 'Add bookable dates' }).click();
    const list = page.getByRole('list', { name: 'Bookable dates' });
    await expect(list).toContainText(`${from} to ${to}`);

    // HTL-04: dates that overlap an existing range are refused with the API's reason.
    await page.locator('[name="add-from"]').fill(dayFromNow(15));
    await page.locator('[name="add-to"]').fill(dayFromNow(25));
    await page.getByRole('button', { name: 'Add bookable dates' }).click();
    await expect(page.getByRole('alert').first()).toContainText(/overlap/i);

    // HTL-05: change the existing range (PATCH replaces the list).
    const shorter = dayFromNow(18);
    await page
      .getByRole('button', { name: `Change dates ${from} to ${to}` })
      .click();
    await page.locator('[name="edit-to"]').fill(shorter);
    await page.getByRole('button', { name: 'Save dates' }).click();
    await expect(list).toContainText(`${from} to ${shorter}`);

    // HTL-05: remove it after confirming.
    await page
      .getByRole('button', { name: `Remove dates ${from} to ${shorter}` })
      .click();
    // Scoped to the dialog: 'Remove dates' is also a substring of the row's trigger label, which a
    // click can reach before the dialog has opened.
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Remove dates' })
      .click();
    await expect(page.getByText(/No bookable dates yet/)).toBeVisible();

    // HTL-06: a room never reserved can be deleted, after confirming.
    await page.getByRole('button', { name: 'Delete room' }).click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Delete room' })
      .click();
    await expect(page).toHaveURL(/\/moderator\/hotel\/rooms$/);
    await expect(
      page.getByRole('listitem').filter({ hasText: number }),
    ).toHaveCount(0);
  });
});

test.describe('HTL-01 HTL-08 HTL-09 HTL-22 the hotel dashboard sections and their scope', () => {
  test('a hotel moderator opens every section; a traveller is refused', async ({
    page,
  }) => {
    await signIn(page.request, MODERATOR);
    for (const [path, heading] of [
      ['/moderator/hotel', /Hotel/],
      ['/moderator/hotel/policies', /Policies/],
      ['/moderator/hotel/rooms', /Rooms/],
      ['/moderator/hotel/calendar', /calendar/i],
      ['/moderator/hotel/reservations', /Reservations/],
    ] as const) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBe(200);
      await expect(
        page.getByRole('heading', { level: 1, name: heading }),
      ).toBeVisible();
    }
  });

  test('a traveller cannot open the hotel dashboard (ACC-11)', async ({
    page,
  }) => {
    await signIn(page.request, DEMO.traveller);
    const res = await page.goto('/moderator/hotel');
    expect(res?.status()).toBe(404);
  });
});
