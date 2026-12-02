import { describe, expect, it } from 'vitest';
import { accountsHref, parseAccountsQuery } from './accounts-filters';

describe('parseAccountsQuery', () => {
  it('reads valid filters and the page', () => {
    expect(
      parseAccountsQuery({
        q: '  mona ',
        role: 'HOTEL_MODERATOR',
        status: 'SUSPENDED',
        page: '3',
      }),
    ).toEqual({
      filters: { q: 'mona', role: 'HOTEL_MODERATOR', status: 'SUSPENDED' },
      page: 3,
    });
  });

  it('drops invalid values and falls back to page 1', () => {
    expect(
      parseAccountsQuery({
        q: 'x'.repeat(101),
        role: 'ROOT',
        status: 'active',
        page: '0',
      }),
    ).toEqual({ filters: {}, page: 1 });
  });

  it('takes the first value of a repeated key', () => {
    expect(parseAccountsQuery({ role: ['USER', 'ADMIN'] }).filters.role).toBe(
      'USER',
    );
  });
});

describe('accountsHref', () => {
  it('keeps filters, leaves out empty ones and page 1', () => {
    expect(accountsHref({ q: 'a b', status: 'ACTIVE' })).toBe(
      '/admin/accounts?q=a+b&status=ACTIVE',
    );
    expect(accountsHref({}, 2)).toBe('/admin/accounts?page=2');
    expect(accountsHref({})).toBe('/admin/accounts');
  });
});
