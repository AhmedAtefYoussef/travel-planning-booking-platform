import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import type { BudgetEntry } from '../model/entries';
import { BudgetEntries } from './budget-entries';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));
const api = vi.hoisted(() => ({
  createEntry: vi.fn(),
  updateEntry: vi.fn(),
  deleteEntry: vi.fn(),
}));
vi.mock('../api/entries-api', () => api);

const days = [
  { id: 'd1', label: 'Day 1 · Cairo' },
  { id: 'd2', label: 'Day 2 · Luxor' },
];
const currencies = [
  { code: 'EGP', name: 'Egyptian Pound', minorUnits: 2 },
  { code: 'JPY', name: 'Japanese Yen', minorUnits: 0 },
];
const entry: BudgetEntry = {
  id: 'e1',
  itineraryId: 'i1',
  dayId: 'd2',
  category: 'FOOD',
  amountMinor: 2550,
  currency: 'EGP',
  note: 'Dinner',
  bookingId: null,
};

function renderEntries(entries: BudgetEntry[] = [entry]) {
  render(
    <BudgetEntries
      itineraryId="i1"
      entries={entries}
      days={days}
      currencies={currencies}
      defaultCurrency="EGP"
    />,
  );
}

const addForm = () =>
  screen.getByRole('button', { name: 'Add entry' }).closest('form')!;

describe('BudgetEntries (ITN-14)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists each entry with its day, amount and note', () => {
    renderEntries();
    const item = within(
      screen.getByRole('list', { name: 'Budget entries' }),
    ).getByRole('listitem');
    expect(item).toHaveTextContent('Food');
    expect(item).toHaveTextContent('Day 2 · Luxor');
    expect(item).toHaveTextContent(/25\.50/);
    expect(item).toHaveTextContent('Dinner');
  });

  it('says when there are no entries yet', () => {
    renderEntries([]);
    expect(
      screen.getByText('No entries on this page yet.'),
    ).toBeInTheDocument();
  });

  it('adds an entry in minor units on the chosen day, then refreshes the page', async () => {
    api.createEntry.mockResolvedValue({ ...entry, id: 'e2' });
    renderEntries();
    const form = within(addForm());
    fireEvent.change(form.getByLabelText(/Day/), { target: { value: 'd2' } });
    fireEvent.change(form.getByLabelText(/Category/), {
      target: { value: 'ACTIVITIES' },
    });
    fireEvent.change(form.getByLabelText(/Amount/), {
      target: { value: '120.5' },
    });
    fireEvent.click(form.getByRole('button', { name: 'Add entry' }));
    await waitFor(() => expect(api.createEntry).toHaveBeenCalledTimes(1));
    expect(api.createEntry).toHaveBeenCalledWith('i1', 'd2', {
      category: 'ACTIVITIES',
      amountMinor: 12050,
      currency: 'EGP',
    });
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(form.getByLabelText(/Amount/)).toHaveValue('');
  });

  it('checks the amount against the currency before calling the API', async () => {
    renderEntries();
    const form = within(addForm());
    fireEvent.change(form.getByLabelText(/Currency/), {
      target: { value: 'JPY' },
    });
    fireEvent.change(form.getByLabelText(/Amount/), {
      target: { value: '10.5' },
    });
    fireEvent.click(form.getByRole('button', { name: 'Add entry' }));
    expect(
      await form.findByText('Enter a whole amount of 0 or more.'),
    ).toBeInTheDocument();
    expect(api.createEntry).not.toHaveBeenCalled();
  });

  it("shows the API's amountMinor error on the amount field", async () => {
    api.createEntry.mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDATION_FAILED',
        message: 'Validation failed',
        fieldErrors: {
          amountMinor: 'amountMinor must not be greater than 1000000000000',
        },
      }),
    );
    renderEntries();
    const form = within(addForm());
    fireEvent.change(form.getByLabelText(/Amount/), { target: { value: '5' } });
    fireEvent.click(form.getByRole('button', { name: 'Add entry' }));
    expect(
      await form.findByText(
        'amountMinor must not be greater than 1000000000000',
      ),
    ).toBeInTheDocument();
    expect(form.getByLabelText(/Amount/)).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('edits only the changed fields and keeps the day fixed', async () => {
    api.updateEntry.mockResolvedValue({ ...entry, amountMinor: 3000 });
    renderEntries();
    fireEvent.click(
      screen.getByRole('button', { name: 'Edit Food on Day 2 · Luxor' }),
    );
    const form = within(
      screen.getByRole('button', { name: 'Save changes' }).closest('form')!,
    );
    expect(form.queryByRole('combobox', { name: /Day/ })).toBeNull();
    expect(form.getByText('Day 2 · Luxor')).toBeInTheDocument();
    fireEvent.click(form.getByRole('button', { name: 'Save changes' }));
    expect(
      await form.findByText('Change something before saving.'),
    ).toBeInTheDocument();
    fireEvent.change(form.getByLabelText(/Amount/), {
      target: { value: '30' },
    });
    fireEvent.click(form.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(api.updateEntry).toHaveBeenCalledWith('e1', { amountMinor: 3000 }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull(),
    );
  });

  it('asks before deleting, then deletes and refreshes', async () => {
    api.deleteEntry.mockResolvedValue(undefined);
    renderEntries();
    fireEvent.click(
      screen.getByRole('button', { name: 'Delete Food on Day 2 · Luxor' }),
    );
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Delete this entry?',
    });
    expect(api.deleteEntry).not.toHaveBeenCalled();
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Delete entry' }),
    );
    await waitFor(() =>
      expect(api.deleteEntry).toHaveBeenCalledWith('e1', 'i1'),
    );
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it('keeps the dialog open with the reason when deleting fails', async () => {
    api.deleteEntry.mockRejectedValue(
      new ApiError({
        status: 404,
        code: 'NOT_FOUND',
        message: 'Budget entry not found',
      }),
    );
    renderEntries();
    fireEvent.click(
      screen.getByRole('button', { name: 'Delete Food on Day 2 · Luxor' }),
    );
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Delete entry' }),
    );
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
    expect(refresh).not.toHaveBeenCalled();
  });

  it('asks for a day first when the itinerary has none', () => {
    render(
      <BudgetEntries
        itineraryId="i1"
        entries={[]}
        days={[]}
        currencies={currencies}
        defaultCurrency="EGP"
      />,
    );
    expect(
      screen.getByText('Add a day to the itinerary before adding costs.'),
    ).toBeInTheDocument();
  });
  it('marks a row from a linked booking and keeps its amount read-only (ITN-27)', async () => {
    api.updateEntry.mockResolvedValue({});
    renderEntries([
      {
        ...entry,
        category: 'ACCOMMODATION',
        amountMinor: 36000,
        currency: 'EUR',
        note: 'Seine View, 3 nights',
        bookingId: 'h1',
      },
    ]);
    expect(screen.getByText('Booked')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Edit / }));
    const form = screen
      .getByRole('button', { name: 'Save changes' })
      .closest('form')!;
    expect(within(form).queryByLabelText(/Amount/)).not.toBeInTheDocument();
    expect(within(form).queryByLabelText(/Currency/)).not.toBeInTheDocument();
    expect(form).toHaveTextContent(/from the linked booking/);
    fireEvent.change(within(form).getByLabelText(/Note/), {
      target: { value: 'Corner room' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(api.updateEntry).toHaveBeenCalledWith('e1', {
        note: 'Corner room',
      }),
    );
  });
});
