import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CabinFares, type CabinFare } from './cabin-fares';

const economy: CabinFare = {
  id: 'e'.repeat(24),
  class: 'ECONOMY',
  priceMinor: 27500,
  seatsAvailable: 150,
  freeBags: 1,
  maxKgPerBag: 23,
};
const business: CabinFare = {
  id: 'b'.repeat(24),
  class: 'BUSINESS',
  priceMinor: 120000,
  seatsAvailable: 2,
  freeBags: 2,
  maxKgPerBag: 32,
};

const renderFares = (
  overrides: Partial<Parameters<typeof CabinFares>[0]> = {},
) =>
  render(
    <CabinFares
      cabins={[economy, business]}
      currency="USD"
      seatsNeeded={3}
      bookable
      highlightedId={economy.id}
      bookHref={(id) => `/checkout/flight?outbound=FLIGHT:${id}&adults=2`}
      {...overrides}
    />,
  );

/** The phone layout: one card per cabin (the list is hidden from `sm` up). */
const phoneCards = () => {
  const list = screen.getByRole('list', { name: 'Cabins' });
  expect(list.className).toContain('sm:hidden');
  return within(list).getAllByRole('listitem');
};

describe('CabinFares on phones (FLT-17)', () => {
  it('shows each cabin as a card with its fare, seats, baggage and own Book button', () => {
    renderFares();
    const [economyCard] = phoneCards();
    const card = within(economyCard);
    expect(card.getByText('Economy')).toBeInTheDocument();
    expect(card.getByText('$275.00')).toBeInTheDocument();
    expect(card.getByText('150 seats left')).toBeInTheDocument();
    expect(card.getByText('1 × 23 kg free')).toBeInTheDocument();
    const book = card.getByRole('link', { name: 'Book Economy' });
    expect(book).toHaveAttribute(
      'href',
      `/checkout/flight?outbound=FLIGHT:${economy.id}&adults=2`,
    );
    // Full width and at least 44 px tall: easy to see and tap.
    expect(book.className).toMatch(/\bw-full\b/);
    expect(book.className).toMatch(/\bh-11\b/);
  });

  it('marks the cabin chosen in search', () => {
    renderFares();
    const [economyCard, businessCard] = phoneCards();
    expect(economyCard).toHaveAttribute('aria-current', 'true');
    expect(businessCard).not.toHaveAttribute('aria-current');
  });

  it('says when a cabin has too few seats instead of offering Book', () => {
    renderFares();
    const businessCard = within(phoneCards()[1]);
    expect(businessCard.getByText('Not enough seats')).toBeInTheDocument();
    expect(businessCard.queryByRole('link')).not.toBeInTheDocument();
  });

  it('offers no Book button when the flight can no longer be booked', () => {
    renderFares({ bookable: false });
    for (const card of phoneCards())
      expect(within(card).queryByRole('link')).not.toBeInTheDocument();
  });
});

describe('CabinFares on tablets and desktops', () => {
  it('keeps the table, shown from `sm` up, with the same Book links', () => {
    renderFares();
    const table = screen.getByRole('table');
    expect(table.closest('div.hidden')?.className).toContain('sm:block');
    const row = within(table).getByRole('row', { name: /Economy/ });
    expect(
      within(row).getByRole('link', { name: 'Book Economy' }),
    ).toHaveAttribute(
      'href',
      `/checkout/flight?outbound=FLIGHT:${economy.id}&adults=2`,
    );
    expect(within(table).getByText('Not enough seats')).toBeInTheDocument();
  });
});
