import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Breadcrumbs } from '@/shared/ui/breadcrumbs';

describe('Breadcrumbs (GEN-14)', () => {
  const items = [
    { label: 'Blog', href: '/blog' },
    { label: '#cairo', href: '/blog/tags/cairo' },
    { label: 'A week in Cairo' },
  ];

  it('renders a labelled breadcrumb landmark with an ordered trail', () => {
    render(<Breadcrumbs items={items} />);
    const nav = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(nav).getAllByRole('listitem')).toHaveLength(3);
  });

  it('links every ancestor and marks the last crumb as the current page', () => {
    render(<Breadcrumbs items={items} />);
    expect(screen.getByRole('link', { name: 'Blog' })).toHaveAttribute(
      'href',
      '/blog',
    );
    expect(screen.getByRole('link', { name: '#cairo' })).toHaveAttribute(
      'href',
      '/blog/tags/cairo',
    );
    expect(
      screen.queryByRole('link', { name: 'A week in Cairo' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('A week in Cairo')).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('never links the current page, even when it is given an href', () => {
    render(<Breadcrumbs items={[{ label: 'Blog', href: '/blog' }]} />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('Blog')).toHaveAttribute('aria-current', 'page');
  });

  it('renders nothing for an empty trail', () => {
    const { container } = render(<Breadcrumbs items={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
