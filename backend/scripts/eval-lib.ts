/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access -- operational script over untyped JSON responses and documents */
/**
 * Helpers of the final-evaluation seed (scripts/eval-seed.ts): an HTTP client with a cookie jar per
 * account, the real Stripe test-mode payment flow, and direct database access for the states the API
 * cannot reach (a departed flight, an expired hold, a past stay). Everything else goes through the
 * public API, so the seeded data obeys the same rules as data created by hand.
 */
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { MongoClient, type Db } from 'mongodb';

export const API_URL = process.env.API_URL ?? 'http://localhost:3000';
export const MEDIA_DIR = resolve('eval-media');
const STATE_FILE = resolve('.eval-state.json');

export type Json = Record<string, any>;

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set in backend/.env`);
  return value;
}

/** Evaluation date D (YYYY-MM-DD) and D+n. */
export class Dates {
  constructor(readonly d: string) {}
  plus(n: number): string {
    const t = new Date(`${this.d}T00:00:00Z`);
    t.setUTCDate(t.getUTCDate() + n);
    return t.toISOString().slice(0, 10);
  }
  at(n: number, time: string): string {
    return `${this.plus(n)}T${time}`;
  }
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly path: string,
    readonly body: string,
  ) {
    super(`${status} ${path}: ${body.slice(0, 400)}`);
  }
}

export interface Part {
  field: string;
  file: string;
}

/** One signed-in (or anonymous) caller with its own cookies. */
export class Client {
  private cookies = new Map<
    string,
    { name: string; value: string; path: string }
  >();
  constructor(readonly label: string) {}

  /** Cookies are kept per name and path: the API clears a legacy `access_token` on /api right after setting the real one. */
  cookieHeader(requestPath = '/api/'): string {
    return [...this.cookies.values()]
      .filter((c) => requestPath.startsWith(c.path))
      .map((c) => `${c.name}=${c.value}`)
      .join('; ');
  }

  private store(res: Response): void {
    for (const line of res.headers.getSetCookie()) {
      const parts = line.split(';').map((p) => p.trim());
      const eq = parts[0].indexOf('=');
      const name = parts[0].slice(0, eq);
      const value = parts[0].slice(eq + 1);
      const path = parts.find((p) => /^path=/i.test(p))?.slice(5) ?? '/';
      const key = `${name}|${path}`;
      if (/expires=Thu, 01 Jan 1970/i.test(line) || value === '')
        this.cookies.delete(key);
      else this.cookies.set(key, { name, value, path });
    }
  }

  async raw(
    method: string,
    path: string,
    opts: {
      body?: unknown;
      files?: Part[];
      fields?: Record<string, string>;
      query?: Json;
    } = {},
  ): Promise<Response> {
    const headers: Record<string, string> = { 'x-forwarded-for': '10.0.0.1' };
    const cookie = this.cookieHeader(`/api${path}`);
    if (cookie) headers.cookie = cookie;
    let body: BodyInit | undefined;
    if (opts.files || opts.fields) {
      const form = new FormData();
      for (const [k, v] of Object.entries(opts.fields ?? {})) form.append(k, v);
      for (const f of opts.files ?? []) {
        const buf = readFileSync(resolve(MEDIA_DIR, f.file));
        const type = f.file.endsWith('.png')
          ? 'image/png'
          : f.file.endsWith('.pdf')
            ? 'application/pdf'
            : 'image/jpeg';
        form.append(
          f.field,
          new Blob([new Uint8Array(buf)], { type }),
          basename(f.file),
        );
      }
      body = form;
    } else if (opts.body !== undefined) {
      headers['content-type'] = 'application/json';
      body = JSON.stringify(opts.body);
    }
    const qs = opts.query
      ? '?' +
        new URLSearchParams(
          Object.entries(opts.query).map(([k, v]) => [k, String(v)]),
        ).toString()
      : '';
    const res = await fetch(`${API_URL}/api${path}${qs}`, {
      method,
      headers,
      body,
    });
    this.store(res);
    return res;
  }

  async call(
    method: string,
    path: string,
    opts: Parameters<Client['raw']>[2] = {},
  ): Promise<Json> {
    const res = await this.raw(method, path, opts);
    const text = await res.text();
    if (!res.ok) throw new ApiError(res.status, `${method} ${path}`, text);
    return text ? (JSON.parse(text) as Json) : {};
  }

  get = (path: string, query?: Json): Promise<Json> =>
    this.call('GET', path, { query });
  post = (path: string, body?: unknown): Promise<Json> =>
    this.call('POST', path, { body });
  put = (path: string, body?: unknown): Promise<Json> =>
    this.call('PUT', path, { body });
  patch = (path: string, body?: unknown): Promise<Json> =>
    this.call('PATCH', path, { body });
  del = (path: string): Promise<Json> => this.call('DELETE', path);

  async login(email: string, password: string): Promise<Json> {
    return this.post('/auth/login', { email, password });
  }
}

export function idOf(o: Json): string {
  const v = o.id ?? o._id;
  if (!v) throw new Error(`No id in ${JSON.stringify(o).slice(0, 200)}`);
  return String(v);
}

export const sleep = (ms: number): Promise<void> =>
  new Promise((r) => setTimeout(r, ms));

export async function until<T>(
  what: string,
  fn: () => Promise<T | undefined | false>,
  timeoutMs = 90_000,
  everyMs = 1500,
): Promise<T> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}`);
    await sleep(everyMs);
  }
}

/** The ids and facts the steps pass to each other, kept in a git-ignored file so a run can resume. */
export class State {
  data: Json = { done: {}, ids: {} };
  constructor() {
    if (existsSync(STATE_FILE))
      this.data = JSON.parse(readFileSync(STATE_FILE, 'utf8')) as Json;
  }
  save(): void {
    writeFileSync(STATE_FILE, JSON.stringify(this.data, null, 2));
  }
  id(key: string): string {
    const v = this.data.ids[key];
    if (!v) throw new Error(`State has no "${key}"`);
    return v as string;
  }
  set(key: string, value: unknown): void {
    this.data.ids[key] = value;
    this.save();
  }
  reset(): void {
    this.data = { done: {}, ids: {} };
    this.save();
  }
}

export async function openDb(): Promise<{
  db: Db;
  close: () => Promise<void>;
}> {
  const client = new MongoClient(requireEnv('MONGODB_URI'));
  await client.connect();
  return { db: client.db(), close: () => client.close() };
}

/** Stripe test mode, server side: confirms a PaymentIntent with Stripe's published test card. */
export async function stripeConfirm(paymentIntentId: string): Promise<string> {
  const res = await fetch(
    `https://api.stripe.com/v1/payment_intents/${paymentIntentId}/confirm`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${requireEnv('STRIPE_SECRET_KEY')}`,
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        payment_method: 'pm_card_visa',
        return_url: 'http://localhost:3001',
      }).toString(),
    },
  );
  const json = (await res.json()) as Json;
  if (!res.ok)
    throw new Error(
      `Stripe confirm failed: ${JSON.stringify(json.error?.message ?? json)}`,
    );
  return json.status as string;
}

/**
 * Accepts the policies, creates the PaymentIntent, confirms it at Stripe and waits for the webhook to
 * confirm the booking. Needs `stripe listen` forwarding to this API.
 */
export async function payForBooking(
  who: Client,
  type: 'flight' | 'hotel',
  bookingId: string,
): Promise<Json> {
  const base = type === 'flight' ? '/flight-bookings' : '/hotel-bookings';
  const policies = await who.get(`/bookings/${type}/${bookingId}/policies`);
  await who.post(`/bookings/${type}/${bookingId}/accept-policies`, {
    accepted: true,
    version: policies.version,
  });
  const payment = await who.post('/payments', {
    bookingType: type.toUpperCase(),
    bookingId,
  });
  await stripeConfirm(payment.paymentIntentId as string);
  return until(`${type} booking ${bookingId} to be CONFIRMED`, async () => {
    const b = await who.get(`${base}/${bookingId}`);
    return b.status === 'CONFIRMED' ? b : undefined;
  });
}
