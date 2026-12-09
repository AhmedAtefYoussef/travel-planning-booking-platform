import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AdminListEmpty } from './list-states';

const base = {
  title: 'No accounts found',
  filteredText: 'No account matches these filters. Try widening them.',
  noneText: 'There are no accounts yet.',
  clearHref: '/admin/accounts',
  firstPageHref: '/admin/accounts?role=ADMIN',
};

describe('AdminListEmpty (GEN-04)', () => {
  it('says the list is empty, without an action, when no filter is set', () => {
    render(<AdminListEmpty {...base} page={1} filtered={false} />);
    expect(
      screen.getByRole('heading', { name: 'No accounts found' }),
    ).toBeInTheDocument();
    expect(screen.getByText('There are no accounts yet.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('offers Clear filters when the filters match nothing', () => {
    render(<AdminListEmpty {...base} page={1} filtered />);
    expect(
      screen.getByText('No account matches these filters. Try widening them.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Clear filters' })).toHaveAttribute(
      'href',
      '/admin/accounts',
    );
  });

  it('sends a page past the end back to the first page, keeping the filters', () => {
    render(<AdminListEmpty {...base} page={7} filtered />);
    expect(
      screen.getByRole('heading', {
        name: 'This page is past the end of the list',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Go to the first page' }),
    ).toHaveAttribute('href', '/admin/accounts?role=ADMIN');
  });
});
