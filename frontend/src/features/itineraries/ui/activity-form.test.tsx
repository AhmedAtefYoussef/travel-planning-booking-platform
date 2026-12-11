import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { emptyActivityForm } from '../model/activity-form';
import { ActivityForm } from './activity-form';

describe('ActivityForm cost fields (ITN-10, GEN-16)', () => {
  it('locks the cost and says why when the currency list is missing, and still saves the rest', async () => {
    const onSubmit = vi.fn(async () => {});
    render(
      <ActivityForm
        currencies={[]}
        costLockedReason="The currency list could not be loaded."
        defaultValues={emptyActivityForm('EGP')}
        submitLabel="Add activity"
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The currency list could not be loaded.',
    );
    expect(screen.getByLabelText(/Cost/)).toBeDisabled();
    expect(screen.getByRole('combobox', { name: /Currency/ })).toBeDisabled();

    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/Name/), 'Pyramids');
    await user.type(screen.getByLabelText(/Description/), 'Morning visit');
    await user.click(screen.getByRole('button', { name: 'Add activity' }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Pyramids', amount: '' }),
    );
  });

  it('refuses a cost in a currency the list does not have', async () => {
    const onSubmit = vi.fn(async () => {});
    render(
      <ActivityForm
        currencies={[{ code: 'EUR', name: 'Euro', minorUnits: 2 }]}
        defaultValues={emptyActivityForm('JPY')}
        submitLabel="Add activity"
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/Name/), 'Sushi');
    await user.type(screen.getByLabelText(/Description/), 'Dinner');
    await user.type(screen.getByLabelText(/Cost/), '1500');
    await user.click(screen.getByRole('button', { name: 'Add activity' }));
    expect(
      await screen.findByText('Choose a currency from the list.'),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('ActivityForm time zone (GEN-15 L4)', () => {
  it('names the day city and its zone beside the time', () => {
    render(
      <ActivityForm
        currencies={[]}
        place={{ cityName: 'Cairo', timeZone: 'Africa/Cairo' }}
        defaultValues={emptyActivityForm('EGP')}
        submitLabel="Add activity"
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(
      screen.getByText('Optional. Local time in Cairo (Africa/Cairo).'),
    ).toBeInTheDocument();
  });

  it('still says local time in the city when the zone is unknown', () => {
    render(
      <ActivityForm
        currencies={[]}
        place={{ cityName: 'Cairo', timeZone: null }}
        defaultValues={emptyActivityForm('EGP')}
        submitLabel="Add activity"
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(
      screen.getByText('Optional. Local time in Cairo.'),
    ).toBeInTheDocument();
  });
});
