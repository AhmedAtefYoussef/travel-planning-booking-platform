import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { extraBagsLabel, PassengerList } from './passenger-list';

describe('FLT-21 passenger review', () => {
  it('lists each passenger with type and extra bags', () => {
    render(
      <PassengerList
        passengers={[
          {
            type: 'ADULT',
            firstName: 'Mona',
            lastName: 'Adel',
            extraBags: 2,
            extraBagsWeightKg: 30,
          },
          { type: 'INFANT', firstName: 'Omar', lastName: 'Adel', extraBags: 0 },
        ]}
      />,
    );
    expect(screen.getByText('2 passengers')).toBeInTheDocument();
    const [mona, omar] = within(screen.getByRole('list')).getAllByRole(
      'listitem',
    );
    expect(mona).toHaveTextContent('Mona Adel (Adult)');
    expect(mona).toHaveTextContent('2 extra bags (30 kg)');
    expect(omar).toHaveTextContent('Omar Adel (Infant)');
    expect(omar).toHaveTextContent('No extra bags');
  });

  it('words one bag and a missing weight', () => {
    const base = { type: 'CHILD', firstName: 'A', lastName: 'B' } as const;
    expect(extraBagsLabel({ ...base, extraBags: 1 })).toBe('1 extra bag');
    expect(
      extraBagsLabel({ ...base, extraBags: 1, extraBagsWeightKg: 20 }),
    ).toBe('1 extra bag (20 kg)');
  });
});
