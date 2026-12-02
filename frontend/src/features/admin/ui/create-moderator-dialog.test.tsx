import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import type { CreateModeratorBody } from '../model/moderators';
import type { AdminProvider } from '../model/types';
import { CreateModeratorDialog } from './create-moderator-dialog';
import type { ProviderSearchFn } from './provider-picker';

const airline: AdminProvider = {
  id: '6730c5f1e4b0a1b2c3d4e5aa',
  type: 'AIRLINE',
  name: 'EgyptAir',
  code: 'MS',
  cityId: null,
  isActive: true,
};
const hotel: AdminProvider = {
  id: '6730c5f1e4b0a1b2c3d4e5bb',
  type: 'HOTEL',
  name: 'Nile Palace',
  code: null,
  cityId: '6730c5f1e4b0a1b2c3d4e5cc',
  isActive: true,
};

const search: ProviderSearchFn = (query) =>
  Promise.resolve(query.type === 'airline' ? [airline] : [hotel]);

function setup(submit: (body: CreateModeratorBody) => Promise<unknown>) {
  const onCreated = vi.fn();
  render(
    <CreateModeratorDialog
      submit={submit}
      search={search}
      onCreated={onCreated}
      debounceMs={0}
    />,
  );
  return { onCreated };
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Create moderator' }));
  return screen.getByRole('dialog');
}

async function fillValid(
  user: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement,
) {
  await user.type(within(dialog).getByLabelText(/^Name/), 'Mona Manager');
  await user.type(within(dialog).getByLabelText(/^Email/), 'mona@example.com');
  await user.click(
    await within(dialog).findByRole('button', { name: /EgyptAir/ }),
  );
  await user.type(
    within(dialog).getByLabelText(/^Temporary password/),
    'Temp2026x',
  );
}

const submitButton = (dialog: HTMLElement) =>
  within(dialog).getByRole('button', { name: 'Create moderator' });

describe('CreateModeratorDialog validation', () => {
  it('shows every missing field and does not call the API', async () => {
    const user = userEvent.setup();
    const submit = vi.fn().mockResolvedValue({});
    setup(submit);
    const dialog = await openDialog(user);
    await user.click(submitButton(dialog));

    expect(await within(dialog).findByText('Enter a name.')).toBeVisible();
    expect(within(dialog).getByText('Enter an email address.')).toBeVisible();
    expect(
      within(dialog).getByText('Choose the airline or hotel to manage.'),
    ).toBeVisible();
    expect(
      within(dialog).getByText('Use at least 8 characters.'),
    ).toBeVisible();
    expect(submit).not.toHaveBeenCalled();
  });

  it('lists providers of the chosen role and starts the choice again when the role changes', async () => {
    const user = userEvent.setup();
    setup(vi.fn().mockResolvedValue({}));
    const dialog = await openDialog(user);
    await user.click(
      await within(dialog).findByRole('button', { name: /EgyptAir/ }),
    );
    expect(within(dialog).getByText('EgyptAir · MS')).toBeInTheDocument();

    await user.selectOptions(
      within(dialog).getByLabelText(/^Role/),
      'HOTEL_MODERATOR',
    );
    expect(within(dialog).queryByText('EgyptAir · MS')).toBeNull();
    expect(
      await within(dialog).findByRole('button', { name: /Nile Palace/ }),
    ).toBeInTheDocument();
  });
});

describe('CreateModeratorDialog submit', () => {
  it('sends the body, closes and refreshes on success', async () => {
    const user = userEvent.setup();
    const submit = vi.fn().mockResolvedValue({});
    const { onCreated } = setup(submit);
    const dialog = await openDialog(user);
    await fillValid(user, dialog);
    await user.click(submitButton(dialog));

    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(submit).toHaveBeenCalledWith({
      name: 'Mona Manager',
      email: 'mona@example.com',
      role: 'AIRLINE_MODERATOR',
      providerId: airline.id,
      temporaryPassword: 'Temp2026x',
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('puts an API field error next to its input', async () => {
    const user = userEvent.setup();
    const submit = vi.fn().mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'EMAIL_ALREADY_REGISTERED',
        message: 'Email already registered',
        fieldErrors: { email: 'This email is already registered.' },
      }),
    );
    const { onCreated } = setup(submit);
    const dialog = await openDialog(user);
    await fillValid(user, dialog);
    await user.click(submitButton(dialog));

    expect(
      await within(dialog).findByText('This email is already registered.'),
    ).toBeVisible();
    expect(within(dialog).getByLabelText(/^Email/)).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(onCreated).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('maps a taken email without field errors onto the email input', async () => {
    const user = userEvent.setup();
    const submit = vi.fn().mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'EMAIL_ALREADY_REGISTERED',
        message: 'That email is already registered.',
      }),
    );
    setup(submit);
    const dialog = await openDialog(user);
    await fillValid(user, dialog);
    await user.click(submitButton(dialog));

    expect(
      await within(dialog).findByText('That email is already registered.'),
    ).toBeVisible();
    expect(within(dialog).getByLabelText(/^Email/)).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it.each(['NOT_FOUND', 'PROVIDER_INACTIVE'] as const)(
    'maps %s onto the provider picker',
    async (code) => {
      const user = userEvent.setup();
      const submit = vi
        .fn()
        .mockRejectedValue(
          new ApiError({
            status: 409,
            code,
            message: 'This provider cannot be used.',
          }),
        );
      setup(submit);
      const dialog = await openDialog(user);
      await fillValid(user, dialog);
      await user.click(submitButton(dialog));

      expect(
        await within(dialog).findByText('This provider cannot be used.'),
      ).toBeVisible();
      expect(within(dialog).queryByText('Enter an email address.')).toBeNull();
    },
  );
});
