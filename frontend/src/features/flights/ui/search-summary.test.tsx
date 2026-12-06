import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { defaultValues } from '../model/search-params';
import { SearchSummary } from './search-summary';

const values = {
  ...defaultValues(new Date('2027-02-20T12:00:00Z')),
  from: 'CAI',
  to: 'DXB',
  depart: '2027-03-01',
  adults: 2,
  children: 1,
};

/** What a screen reader announces: the text without anything marked aria-hidden. */
function spoken(container: HTMLElement): string {
  const clone = container.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('[aria-hidden="true"]').forEach((e) => e.remove());
  return clone.textContent!.replace(/\s+/g, ' ').trim();
}

/** What a sighted user sees: the text without the screen-reader-only parts. */
function shown(container: HTMLElement): string {
  const clone = container.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('.sr-only').forEach((e) => e.remove());
  return clone.textContent!.replace(/\s+/g, ' ').trim();
}

describe('SearchSummary (GEN-15)', () => {
  it('shows arrows and dots but reads them as words', () => {
    const { container } = render(<SearchSummary values={values} />);
    expect(shown(container)).toBe(
      'CAI → DXB · Mon, Mar 1, 2027 · 2 adults, 1 child · Any cabin',
    );
    expect(spoken(container)).toBe(
      'CAI to DXB, Mon, Mar 1, 2027, 2 adults, 1 child, Any cabin',
    );
    expect(spoken(container)).not.toMatch(/[→⇄·]/);
  });

  it('uses the round-trip arrow, still read as "to"', () => {
    const { container } = render(
      <SearchSummary
        values={{ ...values, trip: 'round', return: '2027-03-08' }}
      />,
    );
    expect(shown(container)).toMatch(
      /^CAI ⇄ DXB · Mon, Mar 1, 2027 to Mon, Mar 8, 2027/,
    );
    expect(spoken(container)).toMatch(
      /^CAI to DXB, Mon, Mar 1, 2027 to Mon, Mar 8, 2027/,
    );
  });
});
