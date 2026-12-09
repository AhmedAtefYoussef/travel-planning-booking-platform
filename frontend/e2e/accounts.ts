import { expect, type APIRequestContext } from '@playwright/test';
import { signIn } from './fixtures';

/** The seeded admin (backend/scripts/start-e2e-server.ts). */
export const ADMIN = { email: 'admin@example.com', password: 'ChangeMe!2026' };
export const PASSWORD = 'E2e-Account-1';

/** A fresh account for one test, so lockouts, suspensions and deactivation never touch the demo users. */
export async function register(request: APIRequestContext, label: string) {
  const email = `e2e.${label}.${Date.now()}.${Math.floor(Math.random() * 1e6)}@example.com`;
  const res = await request.post('/api/auth/register', {
    data: {
      name: `E2E ${label}`,
      email,
      password: PASSWORD,
      acceptTerms: true,
    },
  });
  expect(res.status(), await res.text()).toBe(201);
  const body = (await res.json()) as { id?: string; user?: { id: string } };
  return { email, id: body.id ?? body.user?.id ?? '' };
}

/** An API client signed in as the admin through the Next.js origin. Dispose it when done. */
export async function adminRequest(
  playwright: {
    request: { newContext: (o: object) => Promise<APIRequestContext> };
  },
  baseURL: string | undefined,
) {
  const admin = await playwright.request.newContext({ baseURL });
  await signIn(admin, ADMIN);
  return admin;
}
