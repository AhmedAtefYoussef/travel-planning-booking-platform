import {
  applyDecorators,
  createParamDecorator,
  ExecutionContext,
  Header,
  HttpStatus,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiCookieAuth, ApiExtension, ApiSecurity } from '@nestjs/swagger';
import type { Request } from 'express';
import { AppException } from '../errors/app.exception';
import { ErrorCode } from '../errors/error-codes';
import { ApiErrorResponses } from '../swagger/api-responses.decorator';
import { AUTH_COOKIE, DEV_USER_SECURITY } from '../swagger/swagger.setup';
import { AuthUser, Role } from './auth.types';

export const IS_PUBLIC_KEY = 'auth:isPublic';
export const ROLES_KEY = 'auth:roles';
export const OPTIONAL_AUTH_KEY = 'auth:optional';

/**
 * Opt a route (or controller) out of authentication: guests may call it (brief section 4).
 * Every route is protected by default (GEN-13); each @Public() route is an explicit opt-out that reviewers can find with a search for `@Public(`.
 */
export const Public = () =>
  applyDecorators(
    SetMetadata(IS_PUBLIC_KEY, true),
    ApiExtension('x-public', true),
  );

/**
 * A @Public() route that still recognises a signed-in caller, so it can personalise the answer (for
 * example `likedByMe`). Guests, and callers whose session or account is no longer usable, are treated as
 * guests: the route never answers 401/403 because of the credentials. Read the caller with
 * @OptionalUser(). The cookie session is resolved by AuthGuard like on a protected route.
 * The answer depends on the cookie, so the route sends `Vary: Cookie` and `Cache-Control: private, no-cache`
 * and shared caches never mix per-user bodies. Use it on a handler only, never on a class, and never
 * together with @Roles(): the route would become public.
 */
export const OptionalAuth = () =>
  applyDecorators(
    Public(),
    SetMetadata(OPTIONAL_AUTH_KEY, true),
    Header('Vary', 'Cookie'),
    Header('Cache-Control', 'private, no-cache'),
    ApiCookieAuth(AUTH_COOKIE),
  );

/**
 * Restrict a route (or controller) to roles. With no arguments, any authenticated user may call it.
 * Also documents cookie auth and the 401/403 responses that the openapi-contract check requires.
 *   @Roles(Role.Admin)                  admin only
 *   @Roles(Role.User)                   registered travellers
 *   @Roles()                            any signed-in account
 */
export const Roles = (...roles: Role[]) =>
  applyDecorators(
    SetMetadata(ROLES_KEY, roles),
    ApiCookieAuth(AUTH_COOKIE),
    ApiSecurity(DEV_USER_SECURITY),
    ApiErrorResponses(401, 403),
  );

/** Resolves @CurrentUser(); exported for unit tests. */
export function currentUserFactory(
  _: unknown,
  ctx: ExecutionContext,
): AuthUser {
  const user = ctx.switchToHttp().getRequest<Request>().user;
  if (!user) {
    // Reaching this means @CurrentUser() was used on a @Public() route: a programming error.
    throw new AppException(
      HttpStatus.UNAUTHORIZED,
      ErrorCode.UNAUTHENTICATED,
      'Authentication required',
    );
  }
  return user;
}

/** The caller of an @OptionalAuth() route, or undefined for a guest. */
export const OptionalUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthUser | undefined =>
    ctx.switchToHttp().getRequest<Request>().user,
);

/** The authenticated caller: {id, role, assignedProvider?}. Only valid on protected routes. */
export const CurrentUser = createParamDecorator(currentUserFactory);

/**
 * Route visibility with method-level precedence: a method marked @Public() is open; a method marked
 * @Roles() is protected even inside a @Public() controller; otherwise the controller decides.
 * Both global guards use this, so the two can never disagree.
 */
export function isPublicRoute(
  reflector: Reflector,
  context: ExecutionContext,
): boolean {
  const handler = context.getHandler();
  const handlerPublic = reflector.get<boolean | undefined>(
    IS_PUBLIC_KEY,
    handler,
  );
  if (handlerPublic !== undefined) return handlerPublic;
  if (reflector.get<Role[] | undefined>(ROLES_KEY, handler) !== undefined)
    return false;
  return (
    reflector.get<boolean | undefined>(IS_PUBLIC_KEY, context.getClass()) ===
    true
  );
}

export const ALLOW_PENDING_PASSWORD_CHANGE_KEY =
  'auth:allowPendingPasswordChange';

/**
 * ACC-07a, ACC-13: routes an account may still call while it must replace a temporary password
 * (changing the password itself, and reading who is logged in). Every other protected route answers
 * 403 PASSWORD_CHANGE_REQUIRED until the password is changed.
 */
export const AllowPendingPasswordChange = () =>
  SetMetadata(ALLOW_PENDING_PASSWORD_CHANGE_KEY, true);
