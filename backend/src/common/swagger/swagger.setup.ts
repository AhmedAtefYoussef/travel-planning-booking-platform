import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { ErrorResponseDto, FieldErrorDto } from '../errors/error-response.dto';
import { PaginatedResponseDto } from '../pagination/pagination';

export const SWAGGER_PATH = 'api/docs';
export const AUTH_COOKIE = 'access_token';
/** Dev-only stub-auth header (TRVL-131), accepted only when AUTH_STUB=true outside production. */
export const DEV_USER_SECURITY = 'dev-user';

/**
 * Whether Swagger UI is served: SWAGGER_ENABLED when it is set, otherwise everywhere except production,
 * so a production deployment does not publish a map of every route unless it opts in.
 */
export function isSwaggerEnabled(
  nodeEnv: string | undefined,
  flag: boolean | undefined,
): boolean {
  return flag ?? nodeEnv !== 'production';
}

export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Travel Planning & Booking Platform API')
    .setDescription(
      [
        'NestJS REST API (Milestone 1). Every operation summary starts with its requirement ID from the official workbook.',
        '',
        '* Errors always use the `ErrorResponseDto` shape; validation failures list `fieldErrors` (GEN-02).',
        '* Lists are paginated with a fixed page size of 10; pass `page` only (GEN-05).',
        '* Money is in integer minor units of the platform currency (PAY-04); instants are UTC ISO strings.',
        '* Authentication uses the httpOnly `access_token` cookie set by `POST /api/auth/login` (ACC-19); sign in first, then call protected routes from this page. The `x-dev-user` header is a dev-only fallback that works only when the server runs with `AUTH_STUB=true`.',
      ].join('\n'),
    )
    .setVersion('0.1.0')
    .addCookieAuth(
      AUTH_COOKIE,
      { type: 'apiKey', in: 'cookie', name: AUTH_COOKIE },
      AUTH_COOKIE,
    )
    .addApiKey(
      {
        type: 'apiKey',
        in: 'header',
        name: 'x-dev-user',
        description:
          'Dev-only fallback, honoured only when AUTH_STUB=true (never in production, localhost only; requests forwarded by a proxy are refused). Real clients authenticate with the access_token cookie from POST /api/auth/login. Format ROLE, ROLE:userId or ROLE:userId:providerId (24-hex ids), e.g. ADMIN, USER, HOTEL_MODERATOR.',
      },
      DEV_USER_SECURITY,
    )
    .build();
  return SwaggerModule.createDocument(app, config, {
    extraModels: [ErrorResponseDto, FieldErrorDto, PaginatedResponseDto],
  });
}

export function setupSwagger(app: INestApplication): OpenAPIObject {
  const document = buildOpenApiDocument(app);
  SwaggerModule.setup(SWAGGER_PATH, app, document, {
    swaggerOptions: {
      persistAuthorization: true,
      withCredentials: true,
      tagsSorter: 'alpha',
    },
    customSiteTitle: 'Travel Platform API',
  });
  return document;
}
