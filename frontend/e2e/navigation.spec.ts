import { expect, test } from '@playwright/test';
import { signIn } from './fixtures';

const ADMIN = {
  email: 'admin@example.com',
  password: 'ChangeMe!2026',
} as const;

test.describe('GEN-14 navigation, breadcrumbs and back links', () => {
  test('admin sub-pages show where they are and lead back to the console', async ({
    page,
  }) => {
    await signIn(page.request, ADMIN);
    await page.goto('/admin/accounts');
    const trail = page.getByRole('navigation', { name: 'Breadcrumb' });
    await expect(trail.getByRole('link', { name: 'Admin' })).toBeVisible();
    await expect(trail.getByText('Accounts')).toHaveAttribute(
      'aria-current',
      'page',
    );
    await trail.getByRole('link', { name: 'Admin' }).click();
    await expect(page).toHaveURL(/\/admin$/);
  });

  test('checkout asks before dropping typed passenger details and leaves cleanly otherwise', async ({
    page,
  }) => {
    await signIn(page.request);
    await page.goto(
      '/flights?from=CAI&to=LHR&depart=2028-03-15&adults=1&cabin=ECONOMY',
    );
    await page.getByRole('link', { name: /^Book/ }).first().click();
    await expect(page).toHaveURL(/\/checkout\/flight/);
    const cancel = page.getByRole('link', { name: 'Cancel' });
    // Cancel returns to the flight that was picked (back-links.ts), not the bare search page.
    await expect(cancel).toHaveAttribute('href', /^\/flights\/[a-f0-9]{24}\?/);

    await page
      .getByLabel(/First name/)
      .first()
      .fill('Mona');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByText('Discard your changes?')).toBeVisible();
    await page.getByRole('button', { name: 'Keep editing' }).click();
    await expect(page).toHaveURL(/\/checkout\/flight/);
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'Discard changes' }).click();
    await expect(page).toHaveURL(/\/flights\/[a-f0-9]{24}\?/);
  });

  test('the hotel page goes back to the search it came from', async ({
    page,
  }) => {
    const search =
      'city=cairo&checkIn=2028-03-10&checkOut=2028-03-12&guests=2&rooms=1';
    await page.goto(`/hotels?${search}`);
    await page
      .getByRole('link', { name: /Demo Nile Hotel/ })
      .first()
      .click();
    await expect(page).toHaveURL(/\/hotels\/[a-f0-9]{24}/);
    const back = page.getByRole('link', { name: 'Back to results' });
    await expect(back).toBeVisible();
    await back.click();
    await expect(page).toHaveURL(/\/hotels\?.*city=cairo/);
  });
});
