import { Types } from 'mongoose';
import { Role, type AuthUser } from '../../common/auth/auth.types';
import type {
  CurrencyService,
  ReferenceService,
} from '../../common/contracts/services.contract';
import { AppException } from '../../common/errors/app.exception';
import type { UsersService } from '../users';
import { ItineraryPdfService } from './itinerary-pdf.service';
import type { ItinerariesService } from './itineraries.service';
import type { PublicItinerariesService } from './public-itineraries.service';

const user: AuthUser = {
  id: new Types.ObjectId().toHexString(),
  role: Role.User,
};

function setup(opts: { convert?: jest.Mock; preferred?: string | null } = {}) {
  const ownerId = new Types.ObjectId();
  const stored = { _id: new Types.ObjectId(), ownerId };
  const detail = {
    id: stored._id.toHexString(),
    ownerId: ownerId.toHexString(),
    title: 'Trip',
    countries: ['EG'],
    startDate: '2027-03-01',
    endDate: '2027-03-01',
    visibility: 'PRIVATE',
    dayCount: 1,
    days: [],
    cityGroups: [
      {
        cityId: 'cairo',
        cityName: 'Cairo',
        fromDay: 1,
        toDay: 1,
        startDate: '2027-03-01',
        endDate: '2027-03-01',
        dayCount: 1,
        subtotals: [{ currency: 'EGP', amountMinor: 5000 }],
      },
    ],
    clonedFrom: null,
  };
  const loadViewable = jest.fn().mockResolvedValue(stored);
  const publicItineraries = {
    loadViewable,
    authorOf: jest.fn().mockResolvedValue({ id: 'u', name: 'Mona' }),
  } as unknown as PublicItinerariesService;
  const itineraries = {
    toDetail: jest.fn().mockResolvedValue(detail),
  } as unknown as ItinerariesService;
  const convert =
    opts.convert ??
    jest
      .fn()
      .mockResolvedValue({ amountMinor: 100, rate: 0.02, rateDate: 'D' });
  const currency = {
    convert,
    supportedCurrencies: jest.fn().mockResolvedValue(['USD', 'EUR', 'EGP']),
  } as unknown as CurrencyService;
  const users = {
    findProfile: jest
      .fn()
      .mockResolvedValue(
        opts.preferred === null
          ? null
          : { preferredCurrency: opts.preferred ?? 'EUR' },
      ),
  } as unknown as UsersService;
  const reference = {
    getCountries: jest.fn().mockResolvedValue([{ code: 'EG', name: 'Egypt' }]),
  } as unknown as ReferenceService;
  const config = { get: jest.fn().mockReturnValue('USD') };
  const service = new ItineraryPdfService(
    itineraries,
    publicItineraries,
    users,
    reference,
    currency,
    config as never,
  );
  return { service, loadViewable, convert };
}

describe('ItineraryPdfService (unit): ITN-28', () => {
  it('ITN-28 checks view access with the caller and the id, then makes a PDF', async () => {
    const { service, loadViewable } = setup();
    const out = await service.render(user, 'abc');
    expect(loadViewable).toHaveBeenCalledWith(user, 'abc');
    expect(out.filename).toBe('itinerary-trip.pdf');
    expect(out.pdf.subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('ITN-28 converts to the requested currency, else the preferred one, else the platform one', async () => {
    const requested = setup();
    await requested.service.render(user, 'abc', 'EGP');
    expect(requested.convert).not.toHaveBeenCalled(); // already in EGP

    const preferred = setup({ preferred: 'EUR' });
    await preferred.service.render(user, 'abc');
    expect(preferred.convert).toHaveBeenCalledWith(5000, 'EGP', 'EUR');

    const guest = setup();
    await guest.service.render(undefined, 'abc');
    expect(guest.convert).toHaveBeenCalledWith(5000, 'EGP', 'USD');
  });

  it('ITN-28 an exchange-rate failure does not fail the PDF', async () => {
    const convert = jest.fn().mockRejectedValue(new Error('no rate'));
    const { service } = setup({ convert });
    const out = await service.render(user, 'abc', 'EUR');
    expect(out.pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(convert).toHaveBeenCalled();
  });

  it('ITN-28 an unsupported currency is a 400 field error', async () => {
    const { service } = setup();
    await expect(service.render(user, 'abc', 'ZZZ')).rejects.toBeInstanceOf(
      AppException,
    );
  });
});
