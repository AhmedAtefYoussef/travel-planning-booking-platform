import { expect, test } from '@playwright/test';
import { PASSWORD, adminRequest, register } from './accounts';
import { signIn } from './fixtures';

test.describe('GEN-01 notifications bell, list, mark read', () => {
  test('unread count, pages of 10, mark one read, mark all read', async ({
    page,
    request,
    playwright,
    baseURL,
  }) => {
    // Six suspend and reactivate rounds make the admin send 12 account notifications to this user.
    const { email, id } = await register(request, 'notify');
    const admin = await adminRequest(playwright, baseURL);
    for (let round = 0; round < 6; round += 1) {
      for (const action of ['suspend', 'reactivate'] as const) {
        const res = await admin.patch(`/api/admin/accounts/${id}/${action}`, {
          data: { reason: 'e2e notifications' },
        });
        expect(res.ok(), await res.text()).toBe(true);
      }
    }
    await admin.dispose();

    await signIn(page.request, { email, password: PASSWORD });
    await page.goto('/');
    const bell = page.getByRole('link', { name: /^Notifications, 12 unread$/ });
    await expect(bell).toBeVisible();

    await bell.click();
    await expect(page).toHaveURL(/\/account\/notifications$/);
    await expect(
      page.getByRole('heading', { name: 'Notifications' }),
    ).toBeVisible();
    const items = page
      .getByRole('list', { name: 'Notifications' })
      .locator('> li');
    await expect(items).toHaveCount(10);
    await expect(
      page.getByRole('link', { name: /^(Page )?2$/ }).first(),
    ).toBeVisible();

    // Mark one as read: the bell drops to 11.
    await items.first().getByRole('button', { name: 'Mark as read' }).click();
    await expect(
      page.getByRole('link', { name: /^Notifications, 11 unread$/ }),
    ).toBeVisible();

    // The unread tab, page 2 holds the rest, then everything is read.
    await page.goto('/account/notifications?filter=unread&page=2');
    await expect(
      page.getByRole('list', { name: 'Notifications' }).locator('> li'),
    ).toHaveCount(1);
    await page.getByRole('button', { name: 'Mark all as read' }).click();
    await expect(
      page.getByText(/Marked 11 notifications as read/),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Notifications' }),
    ).toBeVisible();
    await page.goto('/account/notifications?filter=unread');
    await expect(
      page.getByRole('heading', { name: 'You are all caught up' }),
    ).toBeVisible();
  });

  test('a guest has no bell, and the page sends them to log in (GEN-01, ACC-10)', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(
      page.getByRole('link', { name: /^Notifications/ }),
    ).toHaveCount(0);
    await page.goto('/account/notifications');
    await expect(page).toHaveURL(/\/login\?next=%2Faccount%2Fnotifications/);
  });
});
