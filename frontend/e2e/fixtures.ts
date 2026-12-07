import type { APIRequestContext } from '@playwright/test';

/** Seeded by backend/scripts/start-e2e-server.ts (demo data from backend/scripts/demo-data.ts). */
export const DEMO = {
  traveller: {
    name: 'Demo Traveller',
    email: 'demo.traveller@example.com',
    password: 'E2e-Demo-Pass1',
  },
  hotel: 'Demo Nile Hotel',
  flight: { number: 'DM101', from: 'CAI', to: 'LHR', date: '2028-03-15' },
} as const;

/** Signs in through the Next.js origin, so the httpOnly cookies land on the app's own domain (ACC-19). */
export async function signIn(
  request: APIRequestContext,
  account: { email: string; password: string } = DEMO.traveller,
): Promise<void> {
  const res = await request.post('/api/auth/login', {
    data: { email: account.email, password: account.password },
  });
  if (!res.ok()) {
    throw new Error(`login failed: ${res.status()} ${await res.text()}`);
  }
}
