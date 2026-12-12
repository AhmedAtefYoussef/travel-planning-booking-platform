import { NextResponse, type NextRequest } from 'next/server';
import {
  CHANGE_PASSWORD_PATH,
  canAccess,
  sectionFor,
  withNext,
} from '@/features/auth';
import { landingAfterLogin } from '@/features/account';
import { readServerEnv } from '@/shared/config/env';
import { MAX_PROXY_BODY_BYTES } from '@/shared/config/upload-limits';
import type { UserProfile } from '@/shared/api/types';
import { forwardedFor } from '@/shared/api/forwarded-for';

/**
 * Route protection that runs before rendering, so the browser gets real HTTP statuses: a 307 to sign
 * in, or a 404 for a section the role may not open (ACC-10, ACC-11). With Cache Components a check
 * inside a page runs after the shell is sent and would answer 200.
 *
 * This only shapes navigation. Every API call is authorised again by the backend (GEN-13), and pages
 * re-check with requireUser() close to their data.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith('/api/')) return limitRequestBody(request);
  if (pathname === '/login' || pathname === '/register') {
    return (await signedInAwayFromSignIn(request)) ?? NextResponse.next();
  }
  const section = sectionFor(pathname);
  if (!section) return (await missingResource(request)) ?? NextResponse.next();

  const here = `${pathname}${search}`;
  // The access cookie expires after 15 minutes; the refresh cookie is scoped to /api/auth and is not
  // visible here, so a missing access cookie goes to the refresh page, which renews the session or
  // sends the visitor to log in.
  if (!request.cookies.has('access_token'))
    return redirectTo(request, withNext('/session/refresh', here));

  const user = await currentUser(request);
  if (user === 'unauthenticated')
    return redirectTo(request, withNext('/session/refresh', here));
  if (user === 'unavailable') return NextResponse.next(); // pages show their own error state

  if (user.mustChangePassword && pathname !== CHANGE_PASSWORD_PATH) {
    // ACC-07a / ACC-10: change the temporary password first, then continue to this page.
    return redirectTo(request, withNext(CHANGE_PASSWORD_PATH, here));
  }
  if (!canAccess(pathname, user.role)) {
    // Without revealing that the section exists.
    return notFoundResponse(request);
  }
  return (await missingResource(request)) ?? NextResponse.next();
}

/**
 * ACC-04 / ACC-10: someone who is already signed in has nothing to do on the log-in or register page, so
 * they are sent on before it renders (to `?next=` or their role's home page, like after a login). The
 * page's own check stays as a fallback. A guest, an expired cookie or an unreachable API gets the page.
 */
async function signedInAwayFromSignIn(request: NextRequest) {
  if (!request.cookies.has('access_token')) return undefined;
  const user = await currentUser(request);
  if (user === 'unauthenticated' || user === 'unavailable') return undefined;
  return redirectTo(
    request,
    landingAfterLogin({
      next: request.nextUrl.searchParams.get('next'),
      role: user.role,
      mustChangePassword: user.mustChangePassword,
    }),
  );
}

/**
 * Detail pages whose resource may not exist, with the API path that answers for it. The status line of a
 * streamed page is sent before its Suspense boundary resolves, so notFound() inside the page still
 * answers 200 (Next.js streaming guide, "The HTTP contract"). Asking the API here, before rendering,
 * gives an unknown id a real 404. A booking of another user is a 404 from the API too (ACC-11), so the
 * two cases look the same and nothing about the booking leaks.
 */
const DETAIL_PAGES: readonly { page: RegExp; api: string }[] = [
  { page: /^\/flights\/([^/]+)\/?$/, api: '/api/flights/' },
  { page: /^\/hotels\/([^/]+)\/?$/, api: '/api/hotels/' },
  {
    page: /^\/bookings\/flights\/([^/]+)\/?$/,
    api: '/api/flight-bookings/',
  },
  {
    page: /^\/bookings\/hotels\/([^/]+)\/?$/,
    api: '/api/hotel-bookings/',
  },
];
const MONGO_ID = /^[a-f0-9]{24}$/i;

/** A 404 response when the page's resource does not exist; undefined to render the page as usual. */
/** Upper bound for the detail-page existence check before the page streams. */
const PRECHECK_TIMEOUT_MS = 3000;

async function missingResource(request: NextRequest) {
  const { pathname } = request.nextUrl;
  for (const { page, api } of DETAIL_PAGES) {
    const id = page.exec(pathname)?.[1];
    if (id === undefined) continue;
    if (!MONGO_ID.test(id)) return notFoundResponse(request);
    try {
      const res = await fetch(`${readServerEnv().BACKEND_URL}${api}${id}`, {
        headers: {
          cookie: request.headers.get('cookie') ?? '',
          ...forwardedFor(request.headers.get('x-forwarded-for')),
        },
        cache: 'no-store',
        // A slow API must not hold up the page: on timeout the page renders as before.
        signal: AbortSignal.timeout(PRECHECK_TIMEOUT_MS),
      });
      // Any other answer (401, 5xx) is left to the page, which shows its own state.
      return res.status === 404 || res.status === 400
        ? notFoundResponse(request)
        : undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function notFoundResponse(request: NextRequest) {
  // Rewriting to a path no route matches renders app/not-found.tsx with status 404.
  return NextResponse.rewrite(new URL('/_forbidden-section', request.url), {
    status: 404,
  });
}

/**
 * Next.js truncates a proxied body above MAX_PROXY_BODY_BYTES, and the API then fails on the broken
 * multipart with a plain-text 500. Answer 413 in the API's error shape instead (GEN-02, GEN-08); the API
 * still enforces its own per-file and per-batch limits on everything smaller.
 */
function limitRequestBody(request: NextRequest) {
  const length = Number(request.headers.get('content-length'));
  if (!Number.isFinite(length) || length <= MAX_PROXY_BODY_BYTES) {
    return NextResponse.next();
  }
  const limitMb = Math.round(MAX_PROXY_BODY_BYTES / (1024 * 1024));
  const message = `The upload is too large. Send at most ${limitMb} MB in one request.`;
  return NextResponse.json(
    {
      statusCode: 413,
      error: 'Payload Too Large',
      code: 'PAYLOAD_TOO_LARGE',
      message,
      // The body is rejected as a whole, so no single form field is blamed (posts send `images`, airlines `logo`).
      fieldErrors: [],
      path: request.nextUrl.pathname,
      timestamp: new Date().toISOString(),
    },
    { status: 413 },
  );
}

async function currentUser(
  request: NextRequest,
): Promise<UserProfile | 'unauthenticated' | 'unavailable'> {
  try {
    const res = await fetch(`${readServerEnv().BACKEND_URL}/api/auth/me`, {
      headers: {
        cookie: request.headers.get('cookie') ?? '',
        ...forwardedFor(request.headers.get('x-forwarded-for')),
      },
      cache: 'no-store',
    });
    if (res.status === 401 || res.status === 403) return 'unauthenticated';
    if (!res.ok) return 'unavailable';
    return (await res.json()) as UserProfile;
  } catch {
    return 'unavailable';
  }
}

function redirectTo(request: NextRequest, path: string) {
  return NextResponse.redirect(new URL(path, request.url));
}

export const config = {
  matcher: [
    '/login',
    '/register',
    '/account/:path*',
    '/admin/:path*',
    '/bookings/:path*',
    '/checkout/:path*',
    '/itineraries/mine/:path*',
    '/blog/mine/:path*',
    '/moderator/:path*',
    '/flights/:id',
    '/hotels/:id',
    // Only multipart uploads are checked, so ordinary API calls never run the proxy.
    {
      source: '/api/:path*',
      has: [
        { type: 'header', key: 'content-type', value: 'multipart/form-data.*' },
      ],
    },
  ],
};
