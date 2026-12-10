import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CurrencyForm } from './currency-form';

describe('CurrencyForm uses the shared NativeSelect (GEN-17)', () => {
  it('keeps the currency picker a labelled select with the kit styling', () => {
    render(
      <CurrencyForm
        action="/itineraries/1/budget"
        currencies={[
          { code: 'EGP', name: 'Egyptian pound', minorUnits: 2 },
          { code: 'USD', name: 'US dollar', minorUnits: 2 },
        ]}
        current="USD"
      />,
    );
    const select = screen.getByLabelText('Show amounts in');
    expect(select.tagName).toBe('SELECT');
    expect(select).toHaveValue('USD');
    expect(select).toHaveClass('h-9', 'rounded-lg');
  });
});
