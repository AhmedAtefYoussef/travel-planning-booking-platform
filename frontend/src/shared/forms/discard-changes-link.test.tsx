import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

import { DiscardChangesLink } from './discard-changes-link';

describe('DiscardChangesLink (GEN-14, GEN-03)', () => {
  it('is a plain link when there is nothing to lose', () => {
    render(<DiscardChangesLink href="/blog/mine" dirty={false} />);
    expect(screen.getByRole('link', { name: 'Cancel' })).toHaveAttribute(
      'href',
      '/blog/mine',
    );
  });

  it('asks before discarding unsaved edits and leaves only on confirm', async () => {
    const user = userEvent.setup();
    push.mockClear();
    render(<DiscardChangesLink href="/blog/mine" dirty />);

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(
      await screen.findByRole('alertdialog', { name: 'Discard your changes?' }),
    ).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Discard changes' }));
    expect(push).toHaveBeenCalledWith('/blog/mine');
  });

  it('stays on the form when the user keeps editing', async () => {
    const user = userEvent.setup();
    push.mockClear();
    render(<DiscardChangesLink href="/blog/mine" dirty />);

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await user.click(
      await screen.findByRole('button', { name: 'Keep editing' }),
    );
    expect(push).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});
