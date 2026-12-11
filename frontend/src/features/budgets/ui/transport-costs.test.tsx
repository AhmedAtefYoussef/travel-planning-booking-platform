import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import type { TransportCost } from '../model/transport';
import { TransportCosts } from './transport-costs';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));
const api = vi.hoisted(() => ({
  createTransport: vi.fn(),
  updateTransport: vi.fn(),
  deleteTransport: vi.fn(),
}));
vi.mock('../api/transport-api', () => api);

const days = [
  { id: 'd1', label: 'Day 1 · Cairo' },
  { id: 'd2', label: 'Day 2 · Luxor' },
];
const cities = [
  {
    country: 'Egypt',
    cities: [
      { cityId: 'cairo', name: 'Cairo' },
      { cityId: 'luxor', name: 'Luxor' },
    ],
  },
  {
    country: 'United Arab Emirates',
    cities: [{ cityId: 'dubai', name: 'Dubai' }],
  },
];
const currencies = [{ code: 'EGP', name: 'Egyptian Pound', minorUnits: 2 }];
const cost: TransportCost = {
  id: 't1',
  itineraryId: 'i1',
  dayId: 'd2',
  mode: 'TRAIN',
  fromCityId: 'cairo',
  toCityId: 'luxor',
  amountMinor: 45000,
  currency: 'EGP',
  bookingId: null,
};

function renderCosts(
  costs: TransportCost[] = [cost],
  cityGroups: typeof cities = cities,
) {
  render(
    <TransportCosts
      itineraryId="i1"
      costs={costs}
      days={days}
      cities={cityGroups}
      currencies={currencies}
      defaultCurrency="EGP"
    />,
  );
}

const addForm = () =>
  within(
    screen.getByRole('button', { name: 'Add transport' }).closest('form')!,
  );

describe('TransportCosts (ITN-16)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lists each trip with its mode, cities, amount and day', () => {
    renderCosts();
    const item = within(
      screen.getByRole('list', { name: 'Transport costs' }),
    ).getByRole('listitem');
    expect(item).toHaveTextContent('Train');
    expect(item).toHaveTextContent('Cairo');
    expect(item).toHaveTextContent('Luxor');
    expect(item).toHaveTextContent(/450\.00/);
    expect(item).toHaveTextContent('Day 2 · Luxor');
  });

  it('offers the cities grouped by country', () => {
    renderCosts();
    const from = addForm().getByLabelText(/From/);
    expect(
      within(from).getByRole('group', { name: 'Egypt' }),
    ).toBeInTheDocument();
    expect(
      within(from).getByRole('option', { name: 'Dubai' }),
    ).toBeInTheDocument();
  });

  it('adds a trip in minor units, then refreshes the page', async () => {
    api.createTransport.mockResolvedValue({ ...cost, id: 't2' });
    renderCosts([]);
    const form = addForm();
    fireEvent.change(form.getByLabelText(/Mode/), {
      target: { value: 'FLIGHT' },
    });
    fireEvent.change(form.getByLabelText(/From/), {
      target: { value: 'cairo' },
    });
    fireEvent.change(form.getByLabelText(/^To/), {
      target: { value: 'dubai' },
    });
    fireEvent.change(form.getByLabelText(/Amount/), {
      target: { value: '120.75' },
    });
    fireEvent.click(form.getByRole('button', { name: 'Add transport' }));
    await waitFor(() =>
      expect(api.createTransport).toHaveBeenCalledWith('i1', {
        dayId: 'd1',
        mode: 'FLIGHT',
        fromCityId: 'cairo',
        toCityId: 'dubai',
        amountMinor: 12075,
        currency: 'EGP',
      }),
    );
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it('stops a trip to the same city before calling the API', async () => {
    renderCosts([]);
    const form = addForm();
    fireEvent.change(form.getByLabelText(/From/), {
      target: { value: 'cairo' },
    });
    fireEvent.change(form.getByLabelText(/^To/), {
      target: { value: 'cairo' },
    });
    fireEvent.change(form.getByLabelText(/Amount/), { target: { value: '5' } });
    fireEvent.click(form.getByRole('button', { name: 'Add transport' }));
    expect(
      await form.findByText('Choose a different city from where you leave.'),
    ).toBeInTheDocument();
    expect(api.createTransport).not.toHaveBeenCalled();
  });

  it("shows the API's city error on the matching field", async () => {
    api.createTransport.mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDATION_FAILED',
        message: 'Validation failed',
        fieldErrors: { toCityId: "Unknown city 'atlantis'" },
      }),
    );
    renderCosts([]);
    const form = addForm();
    fireEvent.change(form.getByLabelText(/From/), {
      target: { value: 'cairo' },
    });
    fireEvent.change(form.getByLabelText(/^To/), {
      target: { value: 'luxor' },
    });
    fireEvent.change(form.getByLabelText(/Amount/), { target: { value: '5' } });
    fireEvent.click(form.getByRole('button', { name: 'Add transport' }));
    expect(
      await form.findByText("Unknown city 'atlantis'"),
    ).toBeInTheDocument();
    expect(form.getByLabelText(/^To/)).toHaveAttribute('aria-invalid', 'true');
  });

  it('edits only the changed fields, and the day can change', async () => {
    api.updateTransport.mockResolvedValue({ ...cost, dayId: 'd1' });
    renderCosts();
    fireEvent.click(
      screen.getByRole('button', { name: 'Edit Train from Cairo to Luxor' }),
    );
    const form = within(
      screen.getByRole('button', { name: 'Save changes' }).closest('form')!,
    );
    expect(form.getByLabelText(/Amount/)).toHaveValue('450.00');
    fireEvent.click(form.getByRole('button', { name: 'Save changes' }));
    expect(
      await form.findByText('Change something before saving.'),
    ).toBeInTheDocument();
    fireEvent.change(form.getByLabelText(/Day/), { target: { value: 'd1' } });
    fireEvent.click(form.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(api.updateTransport).toHaveBeenCalledWith('t1', { dayId: 'd1' }),
    );
  });

  it('asks before deleting, then deletes and refreshes', async () => {
    api.deleteTransport.mockResolvedValue(undefined);
    renderCosts();
    fireEvent.click(
      screen.getByRole('button', { name: 'Delete Train from Cairo to Luxor' }),
    );
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Delete this transport cost?',
    });
    expect(api.deleteTransport).not.toHaveBeenCalled();
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Delete transport cost' }),
    );
    await waitFor(() =>
      expect(api.deleteTransport).toHaveBeenCalledWith('t1', 'i1'),
    );
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it('explains when the city list could not be loaded', () => {
    renderCosts([], []);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The city list could not be loaded.',
    );
    expect(screen.queryByRole('button', { name: 'Add transport' })).toBeNull();
  });
});
