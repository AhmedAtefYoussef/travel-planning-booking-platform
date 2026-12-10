import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { listMyItineraries } = vi.hoisted(() => ({
  listMyItineraries: vi.fn(),
}));
vi.mock('../api/editor-api', () => ({ listMyItineraries }));

import type { MyItineraryOption } from '../model/editor';
import { ItineraryPicker } from './itinerary-picker';

const itinerary = (
  id: string,
  title: string,
  visibility: 'PUBLIC' | 'PRIVATE' = 'PUBLIC',
): MyItineraryOption => ({
  id,
  title,
  countries: ['EG'],
  startDate: '2027-03-01',
  dayCount: 3,
  visibility,
  clonedFrom: null,
  updatedAt: '2026-12-01T10:00:00.000Z',
});
const page = (items: MyItineraryOption[], pageNumber = 1, totalPages = 1) => ({
  items,
  page: pageNumber,
  limit: 10,
  total: items.length,
  totalPages,
});
const control = { id: 'picker', 'aria-invalid': false };

beforeEach(() => vi.clearAllMocks());

describe('ItineraryPicker (BLG-13)', () => {
  it('lists the author’s itineraries with days and visibility, and reports a choice', async () => {
    listMyItineraries.mockResolvedValue(
      page([
        itinerary('a1', 'Egypt in a week'),
        itinerary('b2', 'Nile', 'PRIVATE'),
      ]),
    );
    const onChange = vi.fn();
    render(
      <ItineraryPicker
        control={control}
        value={null}
        onChange={onChange}
        attached={null}
      />,
    );
    expect(
      await screen.findByRole('option', {
        name: 'Egypt in a week (3 days, Public)',
      }),
    ).toBeInTheDocument();
    await userEvent.selectOptions(
      screen.getByRole('combobox'),
      'Nile (3 days, Private)',
    );
    expect(onChange).toHaveBeenCalledWith('b2');
    await userEvent.selectOptions(
      screen.getByRole('combobox'),
      'No itinerary attached',
    );
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('warns that a private itinerary is not visible to readers', async () => {
    listMyItineraries.mockResolvedValue(
      page([itinerary('b2', 'Nile', 'PRIVATE')]),
    );
    render(
      <ItineraryPicker
        control={control}
        value="b2"
        onChange={vi.fn()}
        attached={null}
      />,
    );
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Readers will only see it on your post once you make it public.',
    );
  });

  it('keeps the attached itinerary selectable when it is not on a loaded page', async () => {
    listMyItineraries.mockResolvedValue(page([itinerary('a1', 'Other')]));
    render(
      <ItineraryPicker
        control={control}
        value="z9"
        onChange={vi.fn()}
        attached={{ id: 'z9', title: 'Old trip', dayCount: 2, countries: [] }}
      />,
    );
    expect(
      await screen.findByRole('option', { name: 'Old trip (2 days)' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('combobox')).toHaveValue('z9');
  });

  it('shows the empty state with a link to plan an itinerary', async () => {
    listMyItineraries.mockResolvedValue(page([]));
    render(
      <ItineraryPicker
        control={control}
        value={null}
        onChange={vi.fn()}
        attached={null}
      />,
    );
    expect(
      await screen.findByRole('link', { name: 'Plan one' }),
    ).toHaveAttribute('href', '/itineraries/mine/new');
  });

  it('loads more pages on request without repeating itineraries', async () => {
    listMyItineraries
      .mockResolvedValueOnce(page([itinerary('a1', 'First')], 1, 2))
      .mockResolvedValueOnce(
        page([itinerary('a1', 'First'), itinerary('c3', 'Second')], 2, 2),
      );
    render(
      <ItineraryPicker
        control={control}
        value={null}
        onChange={vi.fn()}
        attached={null}
      />,
    );
    await userEvent.click(
      await screen.findByRole('button', { name: 'Show more itineraries' }),
    );
    expect(await screen.findByRole('option', { name: /Second/ })).toBeVisible();
    expect(screen.getAllByRole('option', { name: /First/ })).toHaveLength(1);
    expect(listMyItineraries).toHaveBeenLastCalledWith(2);
    expect(
      screen.queryByRole('button', { name: 'Show more itineraries' }),
    ).toBeNull();
  });

  it('shows an error with Try again when the list cannot be loaded', async () => {
    listMyItineraries
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce(page([itinerary('a1', 'Egypt')]));
    render(
      <ItineraryPicker
        control={control}
        value={null}
        onChange={vi.fn()}
        attached={null}
      />,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your itineraries could not be loaded.',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() =>
      expect(screen.getByRole('option', { name: /Egypt/ })).toBeVisible(),
    );
  });
});
