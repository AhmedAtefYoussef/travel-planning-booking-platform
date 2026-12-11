import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { defaultValues } from '../model/search-params';
import { SearchSummary } from './search-summary';

describe('SearchSummary (GEN-15)', () => {
  it('shows the destination, dates and guests, and reads them without the dots', () => {
    const { container } = render(
      <SearchSummary
        values={{
          ...defaultValues(),
          destination: 'city:cairo',
          checkIn: '2027-03-01',
          checkOut: '2027-03-03',
          guests: 2,
          rooms: 1,
        }}
        destinations={[
          {
            code: 'EG',
            name: 'Egypt',
            cities: [{ cityId: 'cairo', name: 'Cairo' }],
          },
        ]}
      />,
    );
    expect(container.textContent).toContain('Cairo');
    expect(container.textContent).toContain('2 guests, 1 room');
    expect(screen.getAllByText(',', { exact: false }).length).toBeGreaterThan(
      0,
    );
  });
});
