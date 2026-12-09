import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import { addDays, optimisticMove } from '../model/day-plan';
import type { Itinerary, ItineraryDay } from '../model/days';
import { DayPlanner } from './day-planner';

const { moveDay, refresh, toastError } = vi.hoisted(() => ({
  moveDay: vi.fn(),
  refresh: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('../api/itineraries-api', () => ({
  addDay: vi.fn(),
  deleteDay: vi.fn(),
  moveDay,
  updateDay: vi.fn(),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh }),
}));
vi.mock('sonner', () => ({
  toast: { error: toastError, success: vi.fn() },
}));

function day(n: number, cityId: string): ItineraryDay {
  return {
    id: `d${n}`,
    dayNumber: n,
    date: addDays('2027-03-30', n - 1),
    cityId,
    cityName: cityId,
    notes: '',
    activities: [],
  };
}

/** Three days in three cities; optimisticMove of day 1 onto itself builds the city groups. */
function itinerary(): Itinerary {
  const base: Itinerary = {
    id: 'it',
    ownerId: 'u',
    title: 'Trip',
    countries: ['EG'],
    startDate: '2027-03-30',
    endDate: null,
    visibility: 'PRIVATE',
    dayCount: 3,
    days: [day(1, 'Cairo'), day(2, 'Luxor'), day(3, 'Aswan')],
    cityGroups: [],
    clonedFrom: null,
    createdAt: '',
    updatedAt: '',
  };
  return optimisticMove(base, { dayId: 'd1', position: 1 });
}

/** The city sections in the order they are shown. */
function cityOrder(): string[] {
  return screen
    .getAllByRole('heading', { level: 2 })
    .map((h) => h.textContent ?? '')
    .filter((t) => t !== 'Days');
}

function renderPlanner() {
  render(
    <DayPlanner
      itinerary={itinerary()}
      cities={[]}
      countryNames={{ EG: 'Egypt' }}
      countryCurrency={{ EG: 'EGP' }}
      currencies={[]}
    />,
  );
}

describe('DayPlanner moves (ITN-08)', () => {
  beforeEach(() => {
    moveDay.mockReset();
    toastError.mockReset();
  });

  it('shows the new order at once and keeps Edit and Delete disabled until the API answers', async () => {
    let answer: (value: Itinerary) => void = () => {};
    moveDay.mockReturnValue(new Promise<Itinerary>((r) => (answer = r)));
    renderPlanner();
    expect(cityOrder()).toEqual(['Cairo', 'Luxor', 'Aswan']);

    await userEvent.click(
      screen.getByRole('button', { name: 'Move Day 2 up' }),
    );

    expect(cityOrder()).toEqual(['Luxor', 'Cairo', 'Aswan']);
    expect(moveDay).toHaveBeenCalledWith('it', { dayId: 'd2', position: 1 });
    expect(screen.getByRole('button', { name: 'Edit Day 1' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Delete Day 1' })).toBeDisabled();

    answer(optimisticMove(itinerary(), { dayId: 'd2', position: 1 }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Edit Day 1' })).toBeEnabled(),
    );
    expect(cityOrder()).toEqual(['Luxor', 'Cairo', 'Aswan']);
  });

  it('rolls the order back and explains why when the API refuses the move', async () => {
    moveDay.mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDATION_FAILED',
        message: 'The position is out of range.',
      }),
    );
    renderPlanner();

    await userEvent.click(
      screen.getByRole('button', { name: 'Move Day 1 down' }),
    );

    await waitFor(() =>
      expect(cityOrder()).toEqual(['Cairo', 'Luxor', 'Aswan']),
    );
    expect(toastError).toHaveBeenCalledWith(
      expect.stringContaining('The position is out of range.'),
    );
  });

  it('moves a day with the keyboard through its drag handle', async () => {
    moveDay.mockReturnValue(new Promise<Itinerary>(() => {}));
    renderPlanner();
    const user = userEvent.setup();
    const handle = screen.getByRole('button', { name: 'Reorder Day 1' });

    handle.focus();
    await user.keyboard('[Space]');

    // jsdom has no layout, so dnd-kit cannot compute where a day would land; what this checks is
    // that the handle is keyboard-operable and tells screen readers which day it holds.
    await waitFor(() =>
      expect(
        screen
          .getAllByRole('status')
          .some((n) =>
            /Day 1 \(Cairo\) is over position 1 of 3/.test(n.textContent ?? ''),
          ),
      ).toBe(true),
    );
    expect(handle).toHaveAttribute('aria-pressed', 'true');
    await user.keyboard('[Escape]');
    expect(moveDay).not.toHaveBeenCalled();
  });
});

describe('DayPlanner city list (ITN-05, GEN-16)', () => {
  it('says the city list is missing, offers Try again and cannot add a day without a city', async () => {
    refresh.mockReset();
    render(
      <DayPlanner
        itinerary={itinerary()}
        cities={[]}
        citiesError="The city list could not be loaded."
        countryNames={{ EG: 'Egypt' }}
        countryCurrency={{ EG: 'EGP' }}
        currencies={[]}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Add day' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      'The city list could not be loaded.',
    );
    expect(
      within(dialog).getByRole('button', { name: 'Add day' }),
    ).toBeDisabled();
    await user.click(within(dialog).getByRole('button', { name: 'Try again' }));
    expect(refresh).toHaveBeenCalled();
  });
});
