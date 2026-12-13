import { expect, test } from '@playwright/test';
import { DEMO, signIn } from './fixtures';

test.describe('ACC-10 ACC-11 route protection before rendering', () => {
  test('a guest opening a signed-in page is sent to refresh the session, keeping the target', async ({
    page,
  }) => {
    const res = await page.request.get('/bookings', { maxRedirects: 0 });
    expect(res.status()).toBe(307);
    expect(res.headers()['location']).toContain('/session/refresh');
    expect(res.headers()['location']).toContain('next=%2Fbookings');
  });

  test('a signed-in visitor opening /login or /register is redirected before the page renders', async ({
    page,
  }) => {
    await signIn(page.request);
    const login = await page.request.get('/login?next=%2Fbookings', {
      maxRedirects: 0,
    });
    expect(login.status()).toBe(307);
    expect(new URL(login.headers()['location'], 'http://x').pathname).toBe(
      '/bookings',
    );
    const register = await page.request.get('/register', { maxRedirects: 0 });
    expect(register.status()).toBe(307);
    expect(new URL(register.headers()['location'], 'http://x').pathname).toBe(
      '/',
    );
  });

  test('a traveller opening the admin area gets a 404, not the page', async ({
    page,
  }) => {
    await signIn(page.request);
    const res = await page.goto('/admin');
    expect(res?.status()).toBe(404);
  });
});

test.describe('ACC-04 ACC-19 cookie session through the Next.js origin', () => {
  test('login sets httpOnly cookies only, and pages render as the signed-in user', async ({
    page,
    context,
  }) => {
    await signIn(page.request);
    const cookies = await context.cookies();
    const auth = cookies.filter((c) => /token/i.test(c.name));
    expect(auth.length).toBeGreaterThan(0);
    for (const cookie of auth) expect(cookie.httpOnly).toBe(true);

    const res = await page.goto('/account');
    expect(res?.status()).toBe(200);
    await expect(
      page.getByRole('button', { name: DEMO.traveller.name }),
    ).toBeVisible();

    const stored = await page.evaluate(() =>
      JSON.stringify({ ...localStorage, ...sessionStorage }),
    );
    expect(stored).not.toMatch(/token|eyJ/i);
  });
});

test.describe('ACC-19 GEN-13 no stub authentication through the proxy', () => {
  test('an x-dev-user header sent through the frontend is not a session', async ({
    request,
  }) => {
    const res = await request.get('/api/admin/accounts', {
      headers: { 'x-dev-user': 'ADMIN' },
    });
    expect(res.status()).toBe(401);
  });
});

test.describe('GEN-13 security headers on HTML pages', () => {
  test('the home page cannot be framed or sniffed', async ({ request }) => {
    const res = await request.get('/');
    expect(res.status()).toBe(200);
    const headers = res.headers();
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['content-security-policy']).toContain(
      "frame-ancestors 'none'",
    );
    expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
  });
});
