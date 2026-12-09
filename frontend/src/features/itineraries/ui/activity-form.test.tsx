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
