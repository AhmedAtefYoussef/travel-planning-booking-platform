import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import type { UserProfile } from '@/shared/api/types';

const push = vi.fn();
const router = { push };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

let state: { status: string; user: UserProfile | null } = {
  status: 'guest',
  user: null,
};
vi.mock('./auth-provider', () => ({
  useAuth: () => ({ state, reload: vi.fn(), logout: vi.fn() }),
}));

import { useRequireSignIn } from './use-require-sign-in';

beforeEach(() => {
  push.mockReset();
  state = { status: 'guest', user: null };
  window.history.replaceState(
    null,
    '',
    '/hotels/abc?checkIn=2027-01-01#reviews',
  );
});

describe('useRequireSignIn (ACC-10)', () => {
  it('lets a signed-in user act', () => {
    state = { status: 'authenticated', user: { role: 'USER' } as UserProfile };
    const { result } = renderHook(() => useRequireSignIn());
    let allowed = false;
    act(() => {
      allowed = result.current.requireSignIn();
    });
    expect(allowed).toBe(true);
    expect(push).not.toHaveBeenCalled();
  });

  it('sends a guest to log in and back to this exact page', () => {
    const { result } = renderHook(() => useRequireSignIn());
    let allowed = true;
    act(() => {
      allowed = result.current.requireSignIn();
    });
    expect(allowed).toBe(false);
    expect(push).toHaveBeenCalledWith(
      '/login?next=%2Fhotels%2Fabc%3FcheckIn%3D2027-01-01%23reviews',
    );
  });

  it('can return to another page that holds the action', () => {
    const { result } = renderHook(() => useRequireSignIn());
    act(() => {
      result.current.requireSignIn('/blog/new');
    });
    expect(push).toHaveBeenCalledWith('/login?next=%2Fblog%2Fnew');
  });

  it('treats a still-loading session like a guest (the login page sends signed-in users back)', () => {
    state = { status: 'loading', user: null };
    const { result } = renderHook(() => useRequireSignIn());
    act(() => {
      expect(result.current.requireSignIn()).toBe(false);
    });
    expect(push).toHaveBeenCalledTimes(1);
  });

  it('redirects only on a 401 from the API', () => {
    const { result } = renderHook(() => useRequireSignIn());
    const unauth = new ApiError({
      status: 401,
      code: 'UNAUTHENTICATED',
      message: 'x',
    });
    const forbidden = new ApiError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'x',
    });
    act(() => {
      expect(result.current.signInIfUnauthenticated(forbidden)).toBe(false);
      expect(result.current.signInIfUnauthenticated(new Error('x'))).toBe(
        false,
      );
      expect(result.current.signInIfUnauthenticated(unauth)).toBe(true);
    });
    expect(push).toHaveBeenCalledTimes(1);
  });

  it('keeps the same functions between renders', () => {
    const { result, rerender } = renderHook(() => useRequireSignIn());
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });
});
