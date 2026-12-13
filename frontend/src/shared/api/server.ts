import 'server-only';
import { cookies, headers } from 'next/headers';
import { connection } from 'next/server';
import createClient from 'openapi-fetch';
import { readServerEnv } from '@/shared/config/env';
import { forwardedFor } from './forwarded-for';
import type { paths } from './types';

/**
 * API client for Server Components and Route Handlers. It calls the NestJS API directly (not through
 * the rewrite) and forwards the visitor's cookies so the API authorises the request as that user.
 * It also passes on the visitor's X-Forwarded-For so the API's per-IP rate limit counts the visitor, not this
 * server (ADR-0007). Responses are never cached: they are private to the visitor (Cache Components: dynamic by default).
 * Reading cookies makes the caller dynamic, so render it inside a <Suspense> boundary.
 */
export async function serverApi() {
  // Fetching in the runtime-prefetch stage trips Next.js's "Date.now() while prerendering" error, because
  // undici reads the clock when a response body ends. Everything here is per-request data, so move
  // it to the dynamic stage before any request is made.
  await connection();
  const cookieHeader = (await cookies()).toString();
  const forwarded = forwardedFor((await headers()).get('x-forwarded-for'));
  return createClient<paths>({
    baseUrl: readServerEnv().BACKEND_URL,
    headers: {
      ...(cookieHeader ? { cookie: cookieHeader } : {}),
      ...forwarded,
    },
    cache: 'no-store',
  });
}
