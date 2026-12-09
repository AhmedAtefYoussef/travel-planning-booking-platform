import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const push = vi.fn();
let pathname = '/hotels';
vi.mock('next/navigation', () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push }),
}));

import { SignInLink } from './sign-in-link';

beforeEach(() => {
  push.mockReset();
  pathname = '/hotels';
  window.history.replaceState(null, '', '/hotels');
});

describe('SignInLink (ACC-10)', () => {
  it('links to login with the current page as next', () => {
    render(<SignInLink page="/login">Log in</SignInLink>);
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      '/login?next=%2Fhotels',
    );
  });

  it('keeps the query string on click', () => {
    window.history.replaceState(null, '', '/hotels?city=CAI&page=2');
    render(<SignInLink page="/register">Sign up</SignInLink>);
    fireEvent.click(screen.getByRole('link', { name: 'Sign up' }));
    expect(push).toHaveBeenCalledWith(
      '/register?next=%2Fhotels%3Fcity%3DCAI%26page%3D2',
    );
  });

  it('gives the plain page on the home page and on auth pages', () => {
    pathname = '/';
    const { rerender } = render(<SignInLink page="/login">Log in</SignInLink>);
    expect(screen.getByRole('link')).toHaveAttribute('href', '/login');
    pathname = '/register';
    rerender(<SignInLink page="/login">Log in</SignInLink>);
    expect(screen.getByRole('link')).toHaveAttribute('href', '/login');
  });

  it('closes the mobile menu when followed', () => {
    const onNavigate = vi.fn();
    render(
      <SignInLink page="/login" onNavigate={onNavigate}>
        Log in
      </SignInLink>,
    );
    fireEvent.click(screen.getByRole('link'));
    expect(onNavigate).toHaveBeenCalled();
  });
});
