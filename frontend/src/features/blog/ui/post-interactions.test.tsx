import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PostActions } from './post-interactions';

const auth = vi.hoisted(() => ({
  state: { status: 'guest', user: null } as unknown,
}));
vi.mock('@/features/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/auth')>()),
  useAuth: () => ({ state: auth.state }),
}));
vi.mock('../api/interactions-api', () => ({
  getLikeStatus: () => new Promise(() => {}),
}));

const post = {
  id: 'p1',
  title: 'Aswan by felucca',
  likeCount: 3,
};

describe('PostActions (BLG-06, GEN-09, ACC-10)', () => {
  it('shows guests the like count, a jump to the comments and a login link back to the post', () => {
    auth.state = { status: 'guest', user: null };
    render(<PostActions post={post} />);
    expect(screen.getByText('3 likes')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Jump to comments' }),
    ).toHaveAttribute('href', '#comments');
    expect(
      screen.getByRole('link', { name: 'Log in to like or report this post' }),
    ).toHaveAttribute('href', '/login?next=%2Fblog%2Fp1');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('gives registered users Like and Report', () => {
    auth.state = { status: 'authenticated', user: { id: 'u1', role: 'USER' } };
    render(<PostActions post={post} />);
    expect(screen.getByRole('button', { name: /Like/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(
      screen.getByRole('button', { name: 'Report post "Aswan by felucca"' }),
    ).toBeInTheDocument();
  });

  it('gives admins and providers the counts only', () => {
    auth.state = { status: 'authenticated', user: { id: 'a1', role: 'ADMIN' } };
    render(<PostActions post={post} />);
    expect(screen.getByText('3 likes')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('link', { name: /Log in/ })).toBeNull();
  });
});
