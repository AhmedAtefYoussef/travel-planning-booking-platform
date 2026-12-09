import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import { EMPTY_ITINERARY_FORM } from '../model/itinerary-form';
import { ItineraryForm } from './itinerary-form';

// jsdom has no ResizeObserver; the Radix checkbox measures itself with one.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const COUNTRIES = [
  { code: 'EG', name: 'Egypt' },
  { code: 'AE', name: 'United Arab Emirates' },
];

function renderForm(onSubmit = vi.fn(async () => {})) {
  render(
    <ItineraryForm
      countries={COUNTRIES}
      defaultValues={EMPTY_ITINERARY_FORM}
      submitLabel="Create itinerary"
      onSubmit={onSubmit}
    />,
  );
  return onSubmit;
}

async function fillValid() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText(/Title/), '  Nile week  ');
  await user.click(screen.getByLabelText('Egypt'));
  await user.type(screen.getByLabelText(/Start date/), '2027-05-10');
  return user;
}

describe('ItineraryForm', () => {
  it('shows field messages and does not submit invalid input (GEN-02)', async () => {
    const onSubmit = renderForm();
    await userEvent.click(
      screen.getByRole('button', { name: 'Create itinerary' }),
    );
    expect(await screen.findByText('Enter a title.')).toBeInTheDocument();
    expect(
      screen.getByText('Choose at least one country.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Enter a valid start date.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits trimmed values, Private by default (ITN-01)', async () => {
    const onSubmit = renderForm();
    const user = await fillValid();
    await user.click(screen.getByRole('button', { name: 'Create itinerary' }));
    expect(onSubmit).toHaveBeenCalledWith({
      title: 'Nile week',
      countries: ['EG'],
      startDate: '2027-05-10',
      visibility: 'PRIVATE',
    });
  });

  it('puts API field errors next to their fields, including per-item country errors', async () => {
    renderForm(
      vi.fn(async () => {
        throw new ApiError({
          status: 400,
          code: 'VALIDATION_FAILED',
          message: 'Validation failed',
          fieldErrors: {
            title: 'Title is taken by the API rule',
            'countries[0]': 'Unknown country "EG".',
          },
        });
      }),
    );
    const user = await fillValid();
    await user.click(screen.getByRole('button', { name: 'Create itinerary' }));
    expect(
      await screen.findByText('Title is taken by the API rule'),
    ).toBeInTheDocument();
    expect(screen.getByText('Unknown country "EG".')).toBeInTheDocument();
    // Every error found its field, so no generic message is shown at the top of the form.
    expect(screen.queryByText('Validation failed')).not.toBeInTheDocument();
  });

  it('shows errors that belong to no field at the top of the form', async () => {
    renderForm(
      vi.fn(async () => {
        throw new ApiError({
          status: 503,
          code: 'SERVICE_UNAVAILABLE',
          message: 'Try again in a moment.',
        });
      }),
    );
    const user = await fillValid();
    await user.click(screen.getByRole('button', { name: 'Create itinerary' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Try again in a moment.',
    );
  });

  it('keeps the recovery hint when the session has ended (GEN-16)', async () => {
    renderForm(
      vi.fn(async () => {
        throw new ApiError({
          status: 401,
          code: 'UNAUTHENTICATED',
          message: 'Authentication required',
        });
      }),
    );
    const user = await fillValid();
    await user.click(screen.getByRole('button', { name: 'Create itinerary' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Please sign in again to continue.',
    );
  });

  it('gives each form instance its own checkbox ids', () => {
    renderForm();
    renderForm();
    const boxes = screen.getAllByRole('checkbox', { name: 'Egypt' });
    expect(boxes).toHaveLength(2);
    expect(boxes[0].id).not.toBe(boxes[1].id);
  });
});
