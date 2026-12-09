import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BackLink } from '@/shared/ui/back-link';

describe('BackLink (GEN-14)', () => {
  it('goes to the given parent URL, keeping its query string', () => {
    render(<BackLink href="/blog?q=cairo&page=2">Back to results</BackLink>);
    expect(
      screen.getByRole('link', { name: 'Back to results' }),
    ).toHaveAttribute('href', '/blog?q=cairo&page=2');
  });

  it('defaults its label to "Back" and hides the arrow from screen readers', () => {
    const { container } = render(<BackLink href="/blog" />);
    expect(screen.getByRole('link', { name: 'Back' })).toBeInTheDocument();
    expect(container.querySelector('svg')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });
});
