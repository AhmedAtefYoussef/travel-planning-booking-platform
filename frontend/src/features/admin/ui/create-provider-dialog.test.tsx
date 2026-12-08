import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, networkError } from '@/shared/api/errors';
import type {
  CountryOption,
  CreateAirlineBody,
  CreateHotelBody,
  CreatedAirline,
  CreatedHotel,
} from '../model/provider-create';
import {
  CreateAirlineDialog,
  CreateHotelDialog,
  CreateProviderActions,
} from './create-provider-dialog';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

const createAirlineApi = vi.fn();
const createHotelApi = vi.fn();
const createModeratorApi = vi.fn();
vi.mock('../api/admin-api', () => ({
  createAirline: (body: CreateAirlineBody) => createAirlineApi(body),
  createHotel: (body: CreateHotelBody) => createHotelApi(body),
  createModerator: (body: unknown) => createModeratorApi(body),
  searchProviders: () => Promise.resolve([]),
}));

const airline: CreatedAirline = {
  id: '6730c5f1e4b0a1b2c3d4e5aa',
  name: 'EgyptAir',
  code: 'MS',
  logoUrl: null,
  isActive: true,
  policy: {} as CreatedAirline['policy'],
  createdAt: '2026-12-08T10:00:00.000Z',
  updatedAt: '2026-12-08T10:00:00.000Z',
};
const hotel: CreatedHotel = {
  id: '6730c5f1e4b0a1b2c3d4e5bb',
  name: 'Nile View Hotel',
  address: '12 Corniche El Nil',
  cityId: 'cairo',
  countryCode: 'EG',
  description: '',
  photos: [],
  starClass: 4,
  amenities: [],
  checkInTime: null,
  checkOutTime: null,
  cancellationTiers: [],
  isActive: true,
  createdAt: '2026-12-08T10:00:00.000Z',
  updatedAt: '2026-12-08T10:00:00.000Z',
};

const destinations: CountryOption[] = [
  {
    code: 'EG',
    name: 'Egypt',
    cities: [
      { cityId: 'alexandria', name: 'Alexandria' },
      { cityId: 'cairo', name: 'Cairo' },
    ],
  },
  { code: 'FR', name: 'France', cities: [{ cityId: 'paris', name: 'Paris' }] },
];

type User = ReturnType<typeof userEvent.setup>;

async function fillAirline(user: User, dialog: HTMLElement) {
  await user.type(within(dialog).getByLabelText(/^Name/), 'EgyptAir');
  await user.type(within(dialog).getByLabelText(/^Airline code/), 'ms');
}

async function fillHotel(user: User, dialog: HTMLElement) {
  await user.type(within(dialog).getByLabelText(/^Name/), 'Nile View Hotel');
  await user.type(
    within(dialog).getByLabelText(/^Address/),
    '12 Corniche El Nil',
  );
  await user.selectOptions(within(dialog).getByLabelText(/^Country/), 'EG');
  await user.selectOptions(within(dialog).getByLabelText(/^City/), 'cairo');
}

describe('FLT-01 CreateAirlineDialog', () => {
  async function setup(
    submit: (body: CreateAirlineBody) => Promise<CreatedAirline>,
  ) {
    const user = userEvent.setup();
    const onCreated = vi.fn();
    const onCreateModerator = vi.fn();
    render(
      <CreateAirlineDialog
        submit={submit}
        onCreated={onCreated}
        onCreateModerator={onCreateModerator}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'New airline' }));
    return {
      user,
      onCreated,
      onCreateModerator,
      dialog: screen.getByRole('dialog'),
    };
  }

  it('moves focus into the dialog and labels it', async () => {
    const { dialog } = await setup(vi.fn());
    expect(dialog).toHaveAccessibleName('New airline');
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
  });

  it('shows every problem next to its input and does not call the API', async () => {
    const submit = vi.fn();
    const { user, dialog } = await setup(submit);
    await user.type(within(dialog).getByLabelText(/^Name/), 'E');
    await user.type(within(dialog).getByLabelText(/^Airline code/), 'M');
    await user.click(
      within(dialog).getByRole('button', { name: 'Create airline' }),
    );

    const name = within(dialog).getByLabelText(/^Name/);
    expect(
      await within(dialog).findByText('Enter a name of at least 2 characters.'),
    ).toBeVisible();
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(name).toHaveAccessibleDescription(
      'Enter a name of at least 2 characters.',
    );
    expect(
      within(dialog).getByText('Use 2 or 3 letters or digits, for example MS.'),
    ).toBeVisible();
    expect(submit).not.toHaveBeenCalled();
  });

  it('sends the typed body, toasts and offers the moderator shortcut', async () => {
    const submit = vi.fn().mockResolvedValue(airline);
    const { user, dialog, onCreated, onCreateModerator } = await setup(submit);
    await fillAirline(user, dialog);
    await user.click(
      within(dialog).getByRole('button', { name: 'Create airline' }),
    );

    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(submit).toHaveBeenCalledWith({ name: 'EgyptAir', code: 'MS' });
    expect(await screen.findByText('Airline created')).toBeVisible();

    await user.click(
      screen.getByRole('button', { name: 'Create moderator for this airline' }),
    );
    expect(onCreateModerator).toHaveBeenCalledWith({
      id: airline.id,
      type: 'AIRLINE',
      name: 'EgyptAir',
      code: 'MS',
      cityId: null,
      isActive: true,
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('disables the buttons while the request is running', async () => {
    let finish: (value: CreatedAirline) => void = () => undefined;
    const submit = vi.fn(
      () => new Promise<CreatedAirline>((resolve) => (finish = resolve)),
    );
    const { user, dialog } = await setup(submit);
    await fillAirline(user, dialog);
    await user.click(
      within(dialog).getByRole('button', { name: 'Create airline' }),
    );

    expect(
      await within(dialog).findByRole('button', { name: /Create airline/ }),
    ).toBeDisabled();
    expect(
      within(dialog).getByRole('button', { name: 'Cancel' }),
    ).toBeDisabled();
    expect(within(dialog).getByRole('status')).toHaveTextContent(
      'Creating airline',
    );
    finish(airline);
    expect(await screen.findByText('Airline created')).toBeVisible();
  });

  it('puts the API field errors on the inputs', async () => {
    const submit = vi.fn().mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDATION_FAILED',
        message: 'Validation failed',
        fieldErrors: { code: 'code must be 2-3 letters or digits, e.g. MS' },
      }),
    );
    const { user, dialog, onCreated } = await setup(submit);
    await fillAirline(user, dialog);
    await user.click(
      within(dialog).getByRole('button', { name: 'Create airline' }),
    );

    expect(
      await within(dialog).findByText(
        'code must be 2-3 letters or digits, e.g. MS',
      ),
    ).toBeVisible();
    expect(within(dialog).getByLabelText(/^Airline code/)).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(onCreated).not.toHaveBeenCalled();
    expect(
      within(dialog).getByRole('button', { name: 'Create airline' }),
    ).toBeEnabled();
  });

  it.each([
    ['with the real field error', { code: 'code already exists' }],
    ['without field errors', undefined],
  ])(
    'words a duplicate code (409 DUPLICATE_KEY) under the code input %s',
    async (_l, fieldErrors) => {
      const submit = vi.fn().mockRejectedValue(
        new ApiError({
          status: 409,
          code: 'DUPLICATE_KEY',
          message: 'A record with this code already exists',
          fieldErrors,
        }),
      );
      const { user, dialog } = await setup(submit);
      await fillAirline(user, dialog);
      await user.click(
        within(dialog).getByRole('button', { name: 'Create airline' }),
      );

      expect(
        await within(dialog).findByText(
          'Another airline already uses this code.',
        ),
      ).toBeVisible();
      expect(within(dialog).getByLabelText(/^Airline code/)).toHaveAttribute(
        'aria-invalid',
        'true',
      );
    },
  );

  it('tells the admin to retry when the network is down', async () => {
    const submit = vi.fn().mockRejectedValue(networkError());
    const { user, dialog, onCreated } = await setup(submit);
    await fillAirline(user, dialog);
    await user.click(
      within(dialog).getByRole('button', { name: 'Create airline' }),
    );

    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent(/connect|offline|network|internet/i);
    expect(alert).toHaveTextContent(/try again|retry/i);
    expect(onCreated).not.toHaveBeenCalled();
    expect(within(dialog).getByLabelText(/^Name/)).toHaveValue('EgyptAir');
  });

  it('shows an unexpected failure in a form alert and keeps the input', async () => {
    const submit = vi.fn().mockRejectedValue(
      new ApiError({
        status: 500,
        code: 'INTERNAL_ERROR',
        message: 'Server error',
      }),
    );
    const { user, dialog } = await setup(submit);
    await fillAirline(user, dialog);
    await user.click(
      within(dialog).getByRole('button', { name: 'Create airline' }),
    );

    const alert = await within(dialog).findByRole('alert');
    expect(alert).not.toHaveTextContent(/^Server error$/);
    expect(alert).toHaveTextContent(/try again|retry/i);
    expect(within(dialog).getByLabelText(/^Name/)).toHaveValue('EgyptAir');
  });

  it('starts empty again after it is cancelled', async () => {
    const { user, dialog } = await setup(vi.fn());
    await user.type(within(dialog).getByLabelText(/^Name/), 'Draft');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(screen.getByRole('button', { name: 'New airline' }));
    expect(screen.getByLabelText(/^Name/)).toHaveValue('');
  });
});

describe('HTL-01 CreateHotelDialog', () => {
  async function setup(
    submit: (body: CreateHotelBody) => Promise<CreatedHotel>,
    places: CountryOption[] | null = destinations,
  ) {
    const user = userEvent.setup();
    const onCreated = vi.fn();
    const onCreateModerator = vi.fn();
    render(
      <CreateHotelDialog
        submit={submit}
        destinations={places}
        onCreated={onCreated}
        onCreateModerator={onCreateModerator}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'New hotel' }));
    return {
      user,
      onCreated,
      onCreateModerator,
      dialog: screen.getByRole('dialog'),
    };
  }

  it('shows every missing required field and does not call the API', async () => {
    const submit = vi.fn();
    const { user, dialog } = await setup(submit);
    await user.click(
      within(dialog).getByRole('button', { name: 'Create hotel' }),
    );

    expect(
      await within(dialog).findByText('Enter a name of at least 2 characters.'),
    ).toBeVisible();
    expect(
      within(dialog).getByText('Enter an address of at least 5 characters.'),
    ).toBeVisible();
    expect(within(dialog).getByText('Choose the country.')).toBeVisible();
    expect(within(dialog).getByLabelText(/^Country/)).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(submit).not.toHaveBeenCalled();
  });

  it('lists only the cities of the chosen country and resets the city when it changes', async () => {
    const { user, dialog } = await setup(vi.fn());
    const city = within(dialog).getByLabelText(/^City/);
    expect(city).toBeDisabled();

    await user.selectOptions(within(dialog).getByLabelText(/^Country/), 'EG');
    expect(
      within(city)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Choose a city', 'Alexandria', 'Cairo']);
    await user.selectOptions(city, 'cairo');
    expect(city).toHaveValue('cairo');

    await user.selectOptions(within(dialog).getByLabelText(/^Country/), 'FR');
    expect(city).toHaveValue('');
    expect(
      within(city)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Choose a city', 'Paris']);
  });

  it('sends the required fields only when the optional ones are empty', async () => {
    const submit = vi.fn().mockResolvedValue(hotel);
    const { user, dialog, onCreated } = await setup(submit);
    await fillHotel(user, dialog);
    await user.click(
      within(dialog).getByRole('button', { name: 'Create hotel' }),
    );

    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(submit).toHaveBeenCalledWith({
      name: 'Nile View Hotel',
      address: '12 Corniche El Nil',
      cityId: 'cairo',
    });
  });

  it('sends the optional fields as the typed schema expects', async () => {
    const submit = vi.fn().mockResolvedValue(hotel);
    const { user, dialog } = await setup(submit);
    await fillHotel(user, dialog);
    await user.selectOptions(within(dialog).getByLabelText(/^Star class/), '4');
    await user.type(
      within(dialog).getByLabelText(/^Description/),
      'Riverside hotel.',
    );
    await user.type(
      within(dialog).getByLabelText(/^Amenities/),
      'WiFi, Pool, wifi',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Create hotel' }),
    );

    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
    expect(submit).toHaveBeenCalledWith({
      name: 'Nile View Hotel',
      address: '12 Corniche El Nil',
      cityId: 'cairo',
      description: 'Riverside hotel.',
      starClass: 4,
      amenities: ['WiFi', 'Pool'],
    });
    expect(await screen.findByText('Hotel created')).toBeVisible();
  });

  it('puts the API field errors on the inputs, including a list item', async () => {
    const submit = vi.fn().mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDATION_FAILED',
        message: 'Validation failed',
        fieldErrors: {
          cityId: 'Unknown city',
          'amenities[1]':
            'each value in amenities must be shorter than or equal to 50 characters',
        },
      }),
    );
    const { user, dialog, onCreated } = await setup(submit);
    await fillHotel(user, dialog);
    await user.type(within(dialog).getByLabelText(/^Amenities/), 'WiFi, Pool');
    await user.click(
      within(dialog).getByRole('button', { name: 'Create hotel' }),
    );

    expect(await within(dialog).findByText('Unknown city')).toBeVisible();
    expect(within(dialog).getByLabelText(/^City/)).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(
      within(dialog).getByText(
        'each value in amenities must be shorter than or equal to 50 characters',
      ),
    ).toBeVisible();
    expect(onCreated).not.toHaveBeenCalled();
  });

  it('shows a failure that belongs to no field in a form alert', async () => {
    const submit = vi.fn().mockRejectedValue(new Error('offline'));
    const { user, dialog } = await setup(submit);
    await fillHotel(user, dialog);
    await user.click(
      within(dialog).getByRole('button', { name: 'Create hotel' }),
    );

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Something went wrong. Please try again.',
    );
  });

  it('shows the 5xx wording with a recovery hint and keeps the input', async () => {
    const submit = vi
      .fn()
      .mockRejectedValue(
        new ApiError({ status: 500, code: 'INTERNAL_ERROR', message: 'Down' }),
      );
    const { user, dialog } = await setup(submit);
    await fillHotel(user, dialog);
    await user.click(
      within(dialog).getByRole('button', { name: 'Create hotel' }),
    );

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      /try again|retry/i,
    );
    expect(within(dialog).getByLabelText(/^Name/)).toHaveValue(
      'Nile View Hotel',
    );
  });

  it('explains when the country and city lists could not be loaded', async () => {
    const { dialog } = await setup(vi.fn(), null);
    expect(
      within(dialog).getByText(/country and city lists could not be loaded/),
    ).toBeVisible();
    expect(within(dialog).getByLabelText(/^Country/)).toBeDisabled();
  });
});

describe('ACC-13 moderator shortcut after creating a provider', () => {
  it('opens the create-moderator dialog with the new hotel preselected', async () => {
    const user = userEvent.setup();
    createHotelApi.mockResolvedValue(hotel);
    render(<CreateProviderActions destinations={destinations} />);
    await user.click(screen.getByRole('button', { name: 'New hotel' }));
    const dialog = screen.getByRole('dialog');
    await fillHotel(user, dialog);
    await user.click(
      within(dialog).getByRole('button', { name: 'Create hotel' }),
    );
    await user.click(
      await screen.findByRole('button', {
        name: 'Create moderator for this hotel',
      }),
    );

    const moderator = await screen.findByRole('dialog', {
      name: 'Create moderator',
    });
    expect(within(moderator).getByLabelText(/^Role/)).toHaveValue(
      'HOTEL_MODERATOR',
    );
    expect(within(moderator).getByText(/Nile View Hotel/)).toBeInTheDocument();
    expect(createHotelApi).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalled();

    createModeratorApi.mockResolvedValue({});
    await user.type(within(moderator).getByLabelText(/^Name/), 'Mona Manager');
    await user.type(
      within(moderator).getByLabelText(/^Email/),
      'mona@example.com',
    );
    await user.type(
      within(moderator).getByLabelText(/^Temporary password/),
      'Temp2026x',
    );
    await user.click(
      within(moderator).getByRole('button', { name: 'Create moderator' }),
    );
    await waitFor(() =>
      expect(createModeratorApi).toHaveBeenCalledWith({
        name: 'Mona Manager',
        email: 'mona@example.com',
        role: 'HOTEL_MODERATOR',
        providerId: hotel.id,
        temporaryPassword: 'Temp2026x',
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('opens it for a new airline with the airline role', async () => {
    const user = userEvent.setup();
    createAirlineApi.mockResolvedValue(airline);
    render(<CreateProviderActions destinations={null} />);
    await user.click(screen.getByRole('button', { name: 'New airline' }));
    const dialog = screen.getByRole('dialog');
    await fillAirline(user, dialog);
    await user.click(
      within(dialog).getByRole('button', { name: 'Create airline' }),
    );
    await user.click(
      await screen.findByRole('button', {
        name: 'Create moderator for this airline',
      }),
    );

    const moderator = await screen.findByRole('dialog', {
      name: 'Create moderator',
    });
    expect(within(moderator).getByLabelText(/^Role/)).toHaveValue(
      'AIRLINE_MODERATOR',
    );
    expect(within(moderator).getByText('EgyptAir · MS')).toBeInTheDocument();
    await user.click(within(moderator).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('returns focus to the New airline button when the moderator dialog closes', async () => {
    const user = userEvent.setup();
    createAirlineApi.mockResolvedValue(airline);
    render(<CreateProviderActions destinations={null} />);
    await user.click(screen.getByRole('button', { name: 'New airline' }));
    await fillAirline(user, screen.getByRole('dialog'));
    await user.click(screen.getByRole('button', { name: 'Create airline' }));
    await user.click(
      await screen.findByRole('button', {
        name: 'Create moderator for this airline',
      }),
    );
    const moderator = await screen.findByRole('dialog', {
      name: 'Create moderator',
    });
    await user.click(within(moderator).getByRole('button', { name: 'Cancel' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'New airline' })).toHaveFocus(),
    );
  });

  it('lets the admin skip it with Done', async () => {
    const user = userEvent.setup();
    createAirlineApi.mockResolvedValue(airline);
    render(<CreateProviderActions destinations={null} />);
    await user.click(screen.getByRole('button', { name: 'New airline' }));
    await fillAirline(user, screen.getByRole('dialog'));
    await user.click(screen.getByRole('button', { name: 'Create airline' }));
    await user.click(await screen.findByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
