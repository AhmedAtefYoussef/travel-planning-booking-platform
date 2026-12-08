import type { NextConfig } from 'next';
import { readServerEnv } from './src/shared/config/env';

const { BACKEND_URL } = readServerEnv();

const nextConfig: NextConfig = {
  // Brief section 9: rendering is chosen per route. Cache Components makes data dynamic by default;
  // public pages opt into caching with 'use cache' + cacheLife (ISR), private pages stay per-request.
  cacheComponents: true,
  partialPrefetching: true,
  typedRoutes: true,
  poweredByHeader: false,
  experimental: {
    // Requests to /api are proxied through Next.js, which buffers bodies up to 10 MB by default.
    // GEN-08 allows a batch of 5 images of up to 5 MB each (posts, activities, hotels), so allow
    // 25 MB plus multipart overhead; the API still enforces the per-file and per-batch limits.
    // A body above this limit is still cut off here, so the API answers 500 instead of a clear 400
    // (e.g. 6 x 5 MB, or one 30 MB file). Every upload UI must therefore check the files before
    // sending: JPG/PNG only, at most 5 MB each and at most 5 files (see the itinerary feature's
    // model/images.ts, added in #219).
    proxyClientMaxBodySize: '26mb',
  },
  // The repo root has its own package-lock.json (git hooks); pin the app root so Next.js does not
  // mistake the repository for a monorepo workspace.
  outputFileTracingRoot: __dirname,
  turbopack: {
    root: __dirname,
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' },
    },
  },
  // Security headers for the HTML pages (GEN-13); the API's own responses already carry helmet's.
  // No full CSP yet: Next.js inline scripts and Stripe Elements need a nonce-based policy first, so only
  // framing is restricted here (clickjacking on login, checkout and admin pages).
  async headers() {
    const headers = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      {
        key: 'Permissions-Policy',
        value:
          'camera=(), microphone=(), geolocation=(), payment=(self "https://js.stripe.com")',
      },
    ];
    if (process.env.NODE_ENV === 'production') {
      headers.push({
        key: 'Strict-Transport-Security',
        value: 'max-age=31536000; includeSubDomains',
      });
    }
    return [{ source: '/:path*', headers }];
  },
  // Same-origin API: the browser calls /api/* on this app and Next.js forwards it to the NestJS API,
  // so the httpOnly auth cookies are first-party and no CORS is involved (ACC-19).
  // Uploaded images are served by the API outside /api, so they are forwarded the same way.
  async rewrites() {
    return [
      { source: '/api/:path*', destination: `${BACKEND_URL}/api/:path*` },
      {
        source: '/uploads/:path*',
        destination: `${BACKEND_URL}/uploads/:path*`,
      },
    ];
  },
};

export default nextConfig;
