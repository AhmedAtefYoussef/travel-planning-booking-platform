import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import type { NextFunction, Request, Response } from 'express';
import { resolve } from 'node:path';
import { waitUntil } from '@vercel/functions';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { IntervalJob } from './common/utils/interval-job';
import {
  storedBytes,
  UPLOADED_IMAGES_COLLECTION,
  type StoredImageDoc,
} from './modules/uploads/mongo-uploads.service';

export const API_PREFIX = 'api';

/**
 * Applies the HTTP-level settings that are not DI providers. main.ts, the e2e tests and the OpenAPI
 * generator all call this, so tests and the Swagger contract see exactly what production serves.
 * (The global ValidationPipe, AllExceptionsFilter and GEN-05 middleware are registered in CommonModule.)
 * rawBody cannot be set here: pass { rawBody: true } to NestFactory.create (the Stripe webhook needs it).
 */
export function configureApp(app: INestApplication): INestApplication {
  app.setGlobalPrefix(API_PREFIX);
  // Standard security headers (HSTS, nosniff, frame-ancestors, referrer policy, ...). The CSP keeps Swagger
  // UI working: its bundle and init script are same-origin files, but it styles elements inline and shows
  // data: URIs (logo, icons). Images and uploads may be embedded by the Next.js frontend on another origin.
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  // Behind a reverse proxy, trust its X-Forwarded-For so req.ip (and so the rate limit, ADR-0007) is the client's.
  const proxies = app.get(ConfigService).get<number | string>('TRUST_PROXY');
  if (proxies) {
    (
      app.getHttpAdapter().getInstance() as {
        set?: (setting: string, value: unknown) => void;
      }
    ).set?.('trust proxy', proxies);
  }
  // Do not advertise the server stack (x-powered-by: Express) to clients.
  (
    app.getHttpAdapter().getInstance() as {
      disable?: (setting: string) => void;
    }
  ).disable?.('x-powered-by');
  // GEN-02: register the JSON parser here (Nest then skips its default one, keeping rawBody) and follow it
  // with an error handler. Otherwise Nest turns the parser's SyntaxError into a BadRequestException that
  // carries the raw JSON.parse text, which echoes fragments of the request body back to the client.
  (app as NestExpressApplication).useBodyParser?.('json');
  app.use(maskMalformedJson);
  // Auth uses httpOnly cookies (ACC-19); the frontend calls the API with credentials.
  app.use(cookieParser());
  const origins = (app.get(ConfigService).get<string>('CORS_ORIGINS') ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  app.enableCors({
    origin: origins.length ? origins : false,
    credentials: true,
  });
  serveUploads(app);
  runJobsWithRequests(app);
  app.enableShutdownHooks();
  return app;
}

/**
 * GEN-08: stored images are public and served by URL at /uploads/<folder>/<file>, outside the /api
 * prefix and before any guard. Only files are served: no directory index or redirect, dotfiles denied.
 * `nosniff` makes the browser trust the image Content-Type (taken from the .jpg/.png extension that the
 * upload service chose from the file's bytes) instead of guessing, and the CSP stops a file from running
 * anything if it is ever opened as a document.
 */
function serveUploads(app: INestApplication): void {
  const config = app.get(ConfigService);
  if (config.get<string>('UPLOAD_STORAGE') === 'mongo') {
    serveStoredImages(app);
    return;
  }
  const dir = config.get<string>('UPLOAD_DIR');
  if (!dir) return;
  (app as NestExpressApplication).useStaticAssets?.(resolve(dir), {
    prefix: '/uploads/',
    index: false,
    redirect: false,
    dotfiles: 'deny',
    fallthrough: true,
    setHeaders: (res: { setHeader(name: string, value: string): void }) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    },
  });
}

const STORED_IMAGE_PATH =
  /^\/(posts|activities|hotels|airlines)\/([0-9a-f-]{36})\.(jpg|png)$/;

/**
 * UPLOAD_STORAGE=mongo: the same /uploads/<folder>/<uuid>.<ext> URLs, answered from the stored image
 * documents. Names are random UUIDs that are never reused, so a response may be cached for good.
 */
function serveStoredImages(app: INestApplication): void {
  const connection = app.get<Connection>(getConnectionToken());
  app.use(
    '/uploads',
    (req: Request, res: Response, next: NextFunction): void => {
      const match = STORED_IMAGE_PATH.exec(req.path);
      if ((req.method !== 'GET' && req.method !== 'HEAD') || !match) {
        next();
        return;
      }
      const [, folder, id, ext] = match;
      connection
        .collection<StoredImageDoc>(UPLOADED_IMAGES_COLLECTION)
        .findOne({ folder, file: `${id}.${ext}` })
        .then((doc) => {
          if (!doc) {
            next();
            return;
          }
          res.setHeader('Content-Type', doc.contentType);
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.setHeader(
            'Content-Security-Policy',
            "default-src 'none'; sandbox",
          );
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          res.end(req.method === 'HEAD' ? undefined : storedBytes(doc));
        })
        .catch(next);
    },
  );
}

/**
 * On a host that does not keep the process running between requests (Vercel sets VERCEL), the periodic
 * jobs cannot rely on their timers. Each request starts the jobs that are due, at most every 10 seconds
 * per instance, after the response has been sent (waitUntil keeps the function alive until they finish).
 */
function runJobsWithRequests(app: INestApplication): void {
  if (!process.env.VERCEL) return;
  let lastCheck = 0;
  app.use((_req: Request, _res: Response, next: NextFunction): void => {
    const now = Date.now();
    if (now - lastCheck >= 10_000) {
      lastCheck = now;
      waitUntil(IntervalJob.runDueJobs(false, now));
    }
    next();
  });
}

/**
 * Express error middleware placed right after the JSON parser. A body-parser parse failure becomes a
 * plain client error ({ status: 400, expose, type }) that AllExceptionsFilter maps to the generic
 * "Malformed JSON request body"; every other error passes through unchanged.
 */
export function maskMalformedJson(
  err: unknown,
  _req: unknown,
  _res: unknown,
  next: (err?: unknown) => void,
): void {
  const parseFailed =
    err instanceof SyntaxError &&
    (err as SyntaxError & { type?: unknown }).type === 'entity.parse.failed';
  next(
    parseFailed
      ? Object.assign(new Error('Malformed JSON request body'), {
          status: 400,
          statusCode: 400,
          expose: true,
          type: 'entity.parse.failed',
        })
      : err,
  );
}
