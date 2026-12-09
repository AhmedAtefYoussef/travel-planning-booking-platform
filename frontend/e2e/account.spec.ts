import { expect, test, type Page } from '@playwright/test';
import { PASSWORD, adminRequest, register } from './accounts';
import { DEMO } from './fixtures';

/** The visible input of a form field (a streamed page can briefly hold a hidden copy of it). */
function field(page: Page, name: string) {
  return page.locator(`input[name="${name}"]:visible`);
}

/** Submits the login form and waits for the API's answer. */
async function submitLogin(page: Page) {
  await Promise.all([
    page.waitForResponse(
      (res) =>
        res.url().endsWith('/api/auth/login') &&
        res.request().method() === 'POST',
    ),
    page.getByRole('button', { name: 'Log in' }).click(),
  ]);
}

async function logIn(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel('Email').fill(email);
  await field(page, 'password').fill(password);
  await submitLogin(page);
}

test.describe('ACC-04 ACC-10 guest, login, back to the action', () => {
  test('a guest opening My bookings logs in and returns to it', async ({
    page,
  }) => {
    await page.goto('/bookings');
    await expect(page).toHaveURL(/\/login\?next=%2Fbookings/);
    await expect(page.getByRole('heading', { name: /log in/i })).toBeVisible();
    await logIn(page, DEMO.traveller.email, DEMO.traveller.password);
    await expect(page).toHaveURL(/\/bookings$/);
  });

  test('a guest starting a hotel checkout comes back to the same checkout URL', async ({
    page,
  }) => {
    const id = '6b1950ea366e91caaef3b0c9';
    const target = `/checkout/hotel?hotelId=${id}&checkIn=2028-03-10&checkOut=2028-03-12&rooms=${id}:2:`;
    await page.goto(target);
    await expect(page).toHaveURL(/\/login\?next=/);
    await logIn(page, DEMO.traveller.email, DEMO.traveller.password);
    await expect(page).toHaveURL(
      new RegExp(`/checkout/hotel\\?hotelId=${id}&checkIn=2028-03-10`),
    );
  });

  test('an unknown email and a wrong password give the same message (ACC-04)', async ({
    page,
  }) => {
    await page.goto('/login');
    await logIn(page, 'nobody@example.com', 'Wrong-Pass-1');
    await expect(page.getByText('Invalid email or password.')).toBeVisible();
    await logIn(page, DEMO.traveller.email, 'Wrong-Pass-1');
    await expect(page.getByText('Invalid email or password.')).toBeVisible();
  });
});

test.describe('ACC-05 ACC-04 locked and suspended accounts', () => {
  test('five wrong passwords lock the account and the message says so', async ({
    page,
    request,
  }) => {
    const { email } = await register(request, 'lock');
    await page.goto('/login');
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await logIn(page, email, 'Wrong-Pass-1');
      await expect(page.getByRole('alert').first()).toBeVisible();
    }
    // Even the right password is refused while the account is locked.
    await logIn(page, email, PASSWORD);
    await expect(page.getByRole('alert').first()).toContainText(
      /locked|minute/i,
    );
    await expect(page).toHaveURL(/\/login/);
  });

  test('a suspended account is told so', async ({
    page,
    request,
    playwright,
    baseURL,
  }) => {
    const { email, id } = await register(request, 'suspend');
    const admin = await adminRequest(playwright, baseURL);
    const res = await admin.patch(`/api/admin/accounts/${id}/suspend`, {
      data: { reason: 'e2e' },
    });
    expect(res.ok(), await res.text()).toBe(true);
    await page.goto('/login');
    await logIn(page, email);
    await expect(page.getByText(/account is suspended/i)).toBeVisible();
    await admin.dispose();
  });
});

test.describe('ACC-01 ACC-08 ACC-09 ACC-12 register, profile, password, deactivate', () => {
  test('register, edit the profile, change the password, then deactivate', async ({
    page,
  }) => {
    const email = `e2e.flow.${Date.now()}@example.com`;
    await page.goto('/register');
    await page.getByLabel('Name').fill('Flow Tester');
    await page.getByLabel('Email').fill(email);
    await field(page, 'password').fill(PASSWORD);
    await page.getByLabel(/I accept the terms/).check();
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.goto('/account');
    await page
      .getByRole('textbox', { name: /^Name/ })
      .fill('Flow Tester Renamed');
    await page.getByRole('button', { name: /save/i }).click();
    await expect(page.getByText('Profile saved.')).toBeVisible();

    await page.goto('/account/change-password');
    const next = 'E2e-Account-2';
    await field(page, 'currentPassword').fill(PASSWORD);
    await field(page, 'newPassword').fill(next);
    await field(page, 'confirmPassword').fill(next);
    await page.getByRole('button', { name: 'Change password' }).click();
    await expect(page.getByText(/Password changed/)).toBeVisible();

    await page.goto('/account');
    await page.getByRole('button', { name: 'Deactivate my account' }).click();
    const dialog = page.getByRole('alertdialog');
    await dialog.locator('input[type="password"]').fill(next);
    await dialog.getByRole('button', { name: 'Deactivate' }).click();
    await expect(page).toHaveURL(/\/$/);

    // The account can no longer log in.
    await page.goto('/login');
    await logIn(page, email, next);
    await expect(page.getByRole('alert').first()).toBeVisible();
  });
});

test.describe('ACC-07a ACC-13 temporary password is changed before anything else', () => {
  test('a new moderator is forced to change it, then lands on their home', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const admin = await adminRequest(playwright, baseURL);
    const accounts = await admin.get(
      '/api/admin/accounts?q=demo.hotel%40example.com',
    );
    const provider = (
      (await accounts.json()) as {
        items: { assignedProvider: { providerId: string } }[];
      }
    ).items[0].assignedProvider.providerId;
    const email = `e2e.mod.${Date.now()}@example.com`;
    const created = await admin.post('/api/admin/moderators', {
      data: {
        name: 'E2E Moderator',
        email,
        role: 'HOTEL_MODERATOR',
        providerId: provider,
        temporaryPassword: 'Temp-Pass-1',
      },
    });
    expect(created.status(), await created.text()).toBe(201);
    await admin.dispose();

    await page.goto('/login');
    await logIn(page, email, 'Temp-Pass-1');
    await expect(page).toHaveURL(/\/account\/change-password/);
    await expect(
      page.getByText(/password was set by an administrator/i),
    ).toBeVisible();

    // Every other guarded page keeps sending them back until the password is replaced.
    const blocked = await page.request.get('/moderator/hotel', {
      maxRedirects: 0,
    });
    expect(blocked.status()).toBe(307);

    await field(page, 'currentPassword').fill('Temp-Pass-1');
    await field(page, 'newPassword').fill('Own-Pass-2');
    await field(page, 'confirmPassword').fill('Own-Pass-2');
    await page.getByRole('button', { name: 'Change password' }).click();
    await expect(page).toHaveURL(/\/moderator\/hotel$/);
  });
});
