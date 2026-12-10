import { Role, type AuthUser } from '../../common/auth/auth.types';
import type {
  AccountAdmin,
  AuditService,
  NotificationsService,
  ProviderHolds,
  ProviderState,
  ProviderStatus,
  UpcomingBookings,
} from '../../common/contracts';
import { ParseProviderKindPipe } from './provider-kind.pipe';
import { ProviderActivationService } from './provider-activation.service';

const ADMIN: AuthUser = { id: 'a'.repeat(24), role: Role.Admin };
const PROVIDER = 'c'.repeat(24);
const SESSION = { id: 'tx' };

function store(state: ProviderState | null, changed = true) {
  return {
    find: jest.fn().mockResolvedValue(state),
    findMany: jest.fn().mockResolvedValue(state ? [state] : []),
    setActive: jest.fn().mockResolvedValue(changed),
  } satisfies jest.Mocked<ProviderStatus>;
}

function setup(airline = store(null), hotel = store(null)) {
  const connection = {
    transaction: jest.fn((fn: (s: unknown) => Promise<unknown>) => fn(SESSION)),
  };
  const accounts: jest.Mocked<AccountAdmin> = {
    find: jest.fn(),
    changeStatus: jest.fn(),
    revokeAllSessions: jest.fn(),
    moderatorsOf: jest.fn().mockResolvedValue(['m1', 'm2']),
  };
  const audit: jest.Mocked<AuditService> = {
    record: jest.fn().mockResolvedValue(undefined),
  };
  const notifications: jest.Mocked<NotificationsService> = {
    notify: jest.fn(),
    notifyMany: jest.fn().mockResolvedValue(undefined),
  };
  const bookings: jest.Mocked<UpcomingBookings> = {
    countUpcomingConfirmed: jest.fn(),
    liveBookingsOf: jest.fn().mockResolvedValue([]),
  };
  const holds: jest.Mocked<ProviderHolds> = {
    releaseHoldsOf: jest.fn().mockResolvedValue([]),
  };
  const service = new ProviderActivationService(
    connection as never,
    airline,
    hotel,
    accounts,
    audit,
    notifications,
    bookings,
    holds,
  );
  return { service, accounts, audit, notifications, bookings, holds };
}

const failure = (p: Promise<unknown>) =>
  p.catch((e: unknown) => e) as Promise<{
    status?: number;
    message?: string;
  }>;

describe('ProviderActivationService: ACC-15, GEN-07', () => {
  it('on deactivation also tells travellers with a live Confirmed booking that it stays valid', async () => {
    const hotel = store({ id: PROVIDER, name: 'Nile View', isActive: true });
    const { service, bookings, notifications, audit } = setup(
      store(null),
      hotel,
    );
    bookings.liveBookingsOf.mockResolvedValue([
      { bookingId: 'b1', userId: 'u1' },
    ]);
    const now = new Date('2027-01-01T00:00:00Z');

    await service.setActive(ADMIN, 'hotel', PROVIDER, false, undefined, now);

    expect(bookings.liveBookingsOf).toHaveBeenCalledWith(
      'HOTEL',
      PROVIDER,
      now,
      SESSION,
    );
    const [inputs, session] = notifications.notifyMany.mock.calls[0];
    expect(session).toBe(SESSION);
    expect(inputs).toHaveLength(3); // two moderators and one traveller
    expect(inputs[2]).toEqual({
      userId: 'u1',
      type: 'PROVIDER_DEACTIVATED',
      link: '/bookings/hotels/b1',
      title: 'Update on your hotel booking',
      body: expect.stringContaining('remains valid') as string,
    });
    expect(audit.record.mock.calls[0][0].metadata).toMatchObject({
      moderatorsNotified: 2,
      travellersNotified: 1,
    });
  });

  it('on deactivation releases the open holds after the commit and notifies their owners in-app (ACC-15)', async () => {
    const hotel = store({ id: PROVIDER, name: 'Nile View', isActive: true });
    const { service, holds, notifications } = setup(store(null), hotel);
    holds.releaseHoldsOf.mockResolvedValue([
      { bookingType: 'HOTEL' as never, bookingId: 'h1', userId: 'u9' },
    ]);

    await service.setActive(ADMIN, 'hotel', PROVIDER, false);

    expect(holds.releaseHoldsOf).toHaveBeenCalledWith('HOTEL', PROVIDER);
    expect(notifications.notifyMany).toHaveBeenCalledTimes(2);
    const [inputs, session] = notifications.notifyMany.mock.calls[1];
    expect(session).toBeUndefined(); // after the transaction, not inside it
    expect(inputs).toEqual([
      {
        userId: 'u9',
        type: 'PROVIDER_DEACTIVATED',
        link: '/bookings/hotels/h1',
        title: 'Your hotel hold was released',
        body: expect.stringContaining('cannot be paid') as string,
      },
    ]);
  });

  it('keeps the deactivation when releasing the holds fails, and never releases on reactivation or a refused change', async () => {
    const airline = store({ id: PROVIDER, name: 'EgyptAir', isActive: true });
    const failing = setup(airline);
    failing.holds.releaseHoldsOf.mockRejectedValue(new Error('db down'));
    jest
      .spyOn(failing.service['logger'], 'error')
      .mockImplementation(() => undefined);
    await expect(
      failing.service.setActive(ADMIN, 'airline', PROVIDER, false),
    ).resolves.toMatchObject({ isActive: false });

    const react = setup(
      store({ id: PROVIDER, name: 'EgyptAir', isActive: false }),
    );
    await react.service.setActive(ADMIN, 'airline', PROVIDER, true);
    expect(react.holds.releaseHoldsOf).not.toHaveBeenCalled();

    const raced = setup(
      store({ id: PROVIDER, name: 'EgyptAir', isActive: true }, false),
    );
    await failure(raced.service.setActive(ADMIN, 'airline', PROVIDER, false));
    expect(raced.holds.releaseHoldsOf).not.toHaveBeenCalled();
  });

  it('on reactivation also tells travellers with a live Confirmed booking, once each, and never releases holds', async () => {
    const airline = store({ id: PROVIDER, name: 'EgyptAir', isActive: false });
    const { service, bookings, notifications, audit } = setup(airline);
    bookings.liveBookingsOf.mockResolvedValue([
      { bookingId: 'b1', userId: 'u1' },
      { bookingId: 'b2', userId: 'u1' }, // same traveller, second booking
      { bookingId: 'b3', userId: 'u2' },
    ]);
    const now = new Date('2027-01-01T00:00:00Z');

    await service.setActive(ADMIN, 'airline', PROVIDER, true, undefined, now);

    expect(bookings.liveBookingsOf).toHaveBeenCalledWith(
      'AIRLINE',
      PROVIDER,
      now,
      SESSION,
    );
    const [inputs] = notifications.notifyMany.mock.calls[0];
    expect(inputs).toHaveLength(4); // two moderators, two distinct travellers
    expect(inputs.slice(2)).toEqual([
      {
        userId: 'u1',
        type: 'PROVIDER_REACTIVATED',
        link: '/bookings/flights/b1',
        title: 'Update on your airline booking',
        body: expect.stringContaining('active again') as string,
      },
      expect.objectContaining({
        userId: 'u2',
        link: '/bookings/flights/b3',
      }),
    ]);
    expect(audit.record.mock.calls[0][0].metadata).toMatchObject({
      moderatorsNotified: 2,
      travellersNotified: 2,
    });
  });

  it('notifies a traveller with several live bookings once on deactivation', async () => {
    const hotel = store({ id: PROVIDER, name: 'Nile View', isActive: true });
    const { service, bookings, notifications } = setup(store(null), hotel);
    bookings.liveBookingsOf.mockResolvedValue([
      { bookingId: 'b1', userId: 'u1' },
      { bookingId: 'b2', userId: 'u1' },
    ]);
    await service.setActive(ADMIN, 'hotel', PROVIDER, false);
    expect(notifications.notifyMany.mock.calls[0][0]).toHaveLength(3);
  });

  it('deactivates an airline, notifies each of its moderators and audits it, all in one transaction', async () => {
    const airline = store({ id: PROVIDER, name: 'EgyptAir', isActive: true });
    const hotel = store(null);
    const { service, accounts, audit, notifications } = setup(airline, hotel);

    await expect(
      service.setActive(ADMIN, 'airline', PROVIDER, false, 'licence'),
    ).resolves.toEqual({
      id: PROVIDER,
      type: 'AIRLINE',
      name: 'EgyptAir',
      isActive: false,
    });
    expect(airline.setActive).toHaveBeenCalledWith(PROVIDER, false, SESSION);
    expect(hotel.find).not.toHaveBeenCalled();
    expect(accounts.moderatorsOf).toHaveBeenCalledWith(
      'AIRLINE',
      PROVIDER,
      SESSION,
    );
    const sent = notifications.notifyMany.mock.calls[0];
    expect(sent[1]).toBe(SESSION);
    expect(sent[0].map((n) => [n.userId, n.type, n.link])).toEqual([
      ['m1', 'PROVIDER_DEACTIVATED', '/moderator/airline'],
      ['m2', 'PROVIDER_DEACTIVATED', '/moderator/airline'],
    ]);
    expect(sent[0][0].body).toContain('EgyptAir');
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'DEACTIVATE_PROVIDER',
        targetType: 'AIRLINE',
        targetId: PROVIDER,
        reason: 'licence',
        metadata: {
          providerName: 'EgyptAir',
          moderatorsNotified: 2,
          travellersNotified: 0,
        },
      }),
      SESSION,
    );
  });

  it('reactivates a hotel through the hotel store', async () => {
    const hotel = store({ id: PROVIDER, name: 'Nile Inn', isActive: false });
    const { service, audit, notifications } = setup(store(null), hotel);
    await expect(
      service.setActive(ADMIN, 'hotel', PROVIDER, true),
    ).resolves.toMatchObject({ type: 'HOTEL', isActive: true });
    expect(notifications.notifyMany.mock.calls[0][0][0]).toMatchObject({
      type: 'PROVIDER_REACTIVATED',
      link: '/moderator/hotel',
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'REACTIVATE_PROVIDER',
        targetType: 'HOTEL',
      }),
      SESSION,
    );
  });

  it('is 404 for an unknown provider and 409 when already in that state or changed in parallel', async () => {
    expect(
      await failure(setup().service.setActive(ADMIN, 'hotel', PROVIDER, false)),
    ).toMatchObject({ status: 404, message: 'Hotel not found' });

    const open = store({ id: PROVIDER, name: 'Nile Inn', isActive: true });
    expect(
      await failure(
        setup(store(null), open).service.setActive(
          ADMIN,
          'hotel',
          PROVIDER,
          true,
        ),
      ),
    ).toMatchObject({ status: 409, message: 'Nile Inn is already active' });
    expect(open.setActive).not.toHaveBeenCalled();

    const raced = setup(
      store({ id: PROVIDER, name: 'EgyptAir', isActive: true }, false),
    );
    expect(
      await failure(raced.service.setActive(ADMIN, 'airline', PROVIDER, false)),
    ).toMatchObject({ status: 409 });
    expect(raced.audit.record).not.toHaveBeenCalled();
  });
});

describe('ParseProviderKindPipe: ACC-15', () => {
  it('accepts airline and hotel and rejects anything else with a type field error', () => {
    const pipe = new ParseProviderKindPipe();
    expect(pipe.transform('airline')).toBe('airline');
    expect(pipe.transform('hotel')).toBe('hotel');
    for (const bad of ['AIRLINE', 'train', undefined]) {
      expect(() => pipe.transform(bad)).toThrow(
        expect.objectContaining({ status: 400 }) as Error,
      );
    }
  });
});
