import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { isOwner } from '../../common/auth/access';
import type { AuthUser } from '../../common/auth/auth.types';
import { BookingStatus, BookingType } from '../../common/contracts';
import {
  CURRENCY_SERVICE,
  LINKABLE_BOOKINGS,
  REFERENCE_SERVICE,
} from '../../common/contracts/tokens';
import type {
  CurrencyService,
  LinkableBooking,
  LinkableBookings,
  ReferenceService,
} from '../../common/contracts/services.contract';
import {
  AppException,
  ValidationFailedException,
} from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import type { EnvironmentVariables } from '../../config/env.validation';
import {
  paginate,
  mapPage,
  type Page,
} from '../../common/pagination/pagination';
import {
  Activity,
  groupConsecutiveDaysByCity,
  Itinerary,
  itineraryDayDate,
  ItineraryVisibility,
} from '../itineraries';
import { UsersService } from '../users';
import {
  emptyByCategory,
  groupBudgetItems,
  INTERCITY_TRANSPORT,
  SUMMARY_CATEGORIES,
  type BudgetItem,
} from './budget-rules';
import type {
  BudgetEntryDto,
  BudgetSummaryDto,
  CityGroupTotalDto,
  CreateBudgetEntryDto,
  CreateTransportCostDto,
  DayTotalDto,
  LinkBookingDto,
  LinkedBookingDto,
  RateUsedDto,
  TransportCostDto,
  UpdateBudgetEntryDto,
  UpdateTransportCostDto,
} from './dto/budget.dto';
import { LinkedBookingType } from './dto/budget.dto';
import { BudgetCategory, BudgetEntry } from './schemas/budget-entry.schema';
import { TransportCost, TransportMode } from './schemas/transport-cost.schema';

interface DayLike {
  _id: Types.ObjectId;
  order: number;
  cityId: string;
}
interface ItineraryLike {
  _id: Types.ObjectId;
  ownerId: Types.ObjectId;
  startDate: string;
  visibility: ItineraryVisibility;
  isHidden?: boolean;
  days: DayLike[];
}
type EntryLike = BudgetEntry & { _id: Types.ObjectId };
type TransportLike = TransportCost & { _id: Types.ObjectId };

const ITINERARY_NOT_FOUND = 'Itinerary not found';

/**
 * Itinerary budgets (ITN-14), intercity transport costs (ITN-16) and the converted budget summary
 * (ITN-18). Only the itinerary's owner adds, edits or deletes amounts (ACC-11); a private itinerary
 * answers 404 to anyone else, exactly like an unknown id. Amounts are stored in the currency the user
 * chose and converted only for display (PAY-04), with the newest cached daily rate.
 */
@Injectable()
export class BudgetsService {
  constructor(
    @InjectModel(BudgetEntry.name)
    private readonly entries: Model<BudgetEntry>,
    @InjectModel(TransportCost.name)
    private readonly transports: Model<TransportCost>,
    @InjectModel(Itinerary.name) private readonly itineraries: Model<Itinerary>,
    @InjectModel(Activity.name) private readonly activities: Model<Activity>,
    private readonly users: UsersService,
    @Inject(CURRENCY_SERVICE) private readonly currency: CurrencyService,
    @Inject(REFERENCE_SERVICE) private readonly reference: ReferenceService,
    @Inject(LINKABLE_BOOKINGS) private readonly bookings: LinkableBookings,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  async addEntry(
    user: AuthUser,
    itineraryId: string,
    dayId: string,
    dto: CreateBudgetEntryDto,
  ): Promise<BudgetEntryDto> {
    const itinerary = await this.loadOwned(user, itineraryId);
    this.assertDay(itinerary, dayId, 'dayId', true);
    await this.assertCurrency(dto.currency);
    const entry = await this.entries.create({
      itineraryId: itinerary._id,
      dayId: new Types.ObjectId(dayId),
      category: dto.category,
      amountMinor: dto.amountMinor,
      currency: dto.currency,
      note: dto.note ?? '',
    });
    return toEntryDto(entry);
  }

  async updateEntry(
    user: AuthUser,
    id: string,
    dto: UpdateBudgetEntryDto,
  ): Promise<BudgetEntryDto> {
    const entry = await this.loadEntry(user, id);
    assertEditableAmount(entry.bookingId, dto);
    if (dto.currency !== undefined) await this.assertCurrency(dto.currency);
    // Built field by field from validated values (never the raw body), so no operator can reach the query.
    const set: Partial<BudgetEntry> = {};
    if (dto.category !== undefined) {
      set.category = Object.values(BudgetCategory).find(
        (c) => c === dto.category,
      );
    }
    if (dto.amountMinor !== undefined)
      set.amountMinor = Number(dto.amountMinor);
    if (dto.currency !== undefined) set.currency = String(dto.currency);
    if (dto.note !== undefined) set.note = String(dto.note);
    const updated = await this.entries
      .findOneAndUpdate(
        { _id: entry._id },
        { $set: set },
        { returnDocument: 'after', runValidators: true },
      )
      .lean<EntryLike>()
      .exec();
    if (!updated) throw notFound('Budget entry not found');
    return toEntryDto(updated);
  }

  async removeEntry(user: AuthUser, id: string): Promise<void> {
    const entry = await this.loadEntry(user, id);
    await this.entries.deleteOne({ _id: entry._id }).exec();
  }

  async addTransport(
    user: AuthUser,
    itineraryId: string,
    dto: CreateTransportCostDto,
  ): Promise<TransportCostDto> {
    const itinerary = await this.loadOwned(user, itineraryId);
    this.assertDay(itinerary, dto.dayId, 'dayId');
    await this.assertRoute(dto.fromCityId, dto.toCityId);
    await this.assertCurrency(dto.currency);
    const cost = await this.transports.create({
      itineraryId: itinerary._id,
      dayId: new Types.ObjectId(dto.dayId),
      mode: dto.mode,
      fromCityId: dto.fromCityId,
      toCityId: dto.toCityId,
      amountMinor: dto.amountMinor,
      currency: dto.currency,
    });
    return toTransportDto(cost);
  }

  async updateTransport(
    user: AuthUser,
    id: string,
    dto: UpdateTransportCostDto,
  ): Promise<TransportCostDto> {
    const cost = await this.transports
      .findById(id)
      .lean<TransportLike>()
      .exec();
    if (!cost) throw notFound('Transport cost not found');
    const itinerary = await this.loadOwned(
      user,
      cost.itineraryId.toHexString(),
      'Transport cost not found',
    );
    assertEditableAmount(cost.bookingId, dto);
    if (dto.dayId !== undefined) this.assertDay(itinerary, dto.dayId, 'dayId');
    if (dto.fromCityId !== undefined || dto.toCityId !== undefined) {
      await this.assertRoute(
        dto.fromCityId ?? cost.fromCityId,
        dto.toCityId ?? cost.toCityId,
      );
    }
    if (dto.currency !== undefined) await this.assertCurrency(dto.currency);
    // Built field by field from validated values (never the raw body), so no operator can reach the query.
    const set: Partial<TransportCost> = {};
    if (dto.dayId !== undefined) set.dayId = new Types.ObjectId(dto.dayId);
    if (dto.mode !== undefined) {
      set.mode = Object.values(TransportMode).find((m) => m === dto.mode);
    }
    if (dto.fromCityId !== undefined) set.fromCityId = String(dto.fromCityId);
    if (dto.toCityId !== undefined) set.toCityId = String(dto.toCityId);
    if (dto.amountMinor !== undefined)
      set.amountMinor = Number(dto.amountMinor);
    if (dto.currency !== undefined) set.currency = String(dto.currency);
    const updated = await this.transports
      .findOneAndUpdate(
        { _id: cost._id },
        { $set: set },
        { returnDocument: 'after', runValidators: true },
      )
      .lean<TransportLike>()
      .exec();
    if (!updated) throw notFound('Transport cost not found');
    return toTransportDto(updated);
  }

  async removeTransport(user: AuthUser, id: string): Promise<void> {
    const cost = await this.transports
      .findById(id)
      .lean<TransportLike>()
      .exec();
    if (!cost) throw notFound('Transport cost not found');
    await this.loadOwned(
      user,
      cost.itineraryId.toHexString(),
      'Transport cost not found',
    );
    await this.transports.deleteOne({ _id: cost._id }).exec();
  }

  /**
   * ITN-27: links one of the caller's Confirmed (or Completed) bookings to a day of their itinerary,
   * feeding the budget. A flight becomes an intercity transport cost (ITN-16) from the outbound leg's
   * departure city to its arrival city; a hotel stay becomes an ACCOMMODATION budget entry (ITN-14).
   * Both keep the booking's total and currency, so the summary (ITN-18) converts them like any amount.
   * Someone else's booking answers 404 like an unknown one (ACC-11); a booking is linked once (409).
   */
  async linkBooking(
    user: AuthUser,
    itineraryId: string,
    dto: LinkBookingDto,
  ): Promise<LinkedBookingDto> {
    const itinerary = await this.loadOwned(user, itineraryId);
    this.assertDay(itinerary, dto.dayId, 'dayId');
    const type =
      dto.type === LinkedBookingType.Flight
        ? BookingType.Flight
        : BookingType.Hotel;
    const booking = await this.bookings.findOwned(user.id, type, dto.bookingId);
    if (!booking) throw notFound('Booking not found');
    if (
      booking.status !== BookingStatus.Confirmed &&
      booking.status !== BookingStatus.Completed
    ) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.BOOKING_NOT_CONFIRMED,
        'Only a Confirmed or Completed booking can be linked to an itinerary',
      );
    }
    const linked = {
      itineraryId: itinerary._id,
      bookingId: new Types.ObjectId(booking.id),
    };
    const [inEntries, inTransports] = await Promise.all([
      this.entries.exists(linked).exec(),
      this.transports.exists(linked).exec(),
    ]);
    if (inEntries || inTransports) throw alreadyLinked();
    const dayId = new Types.ObjectId(dto.dayId);
    try {
      if (type === BookingType.Flight) {
        const route = await this.flightRoute(booking);
        const cost = await this.transports.create({
          ...linked,
          dayId,
          mode: TransportMode.Flight,
          fromCityId: route.fromCityId,
          toCityId: route.toCityId,
          amountMinor: booking.totalMinor,
          currency: booking.currency,
        });
        return {
          type: dto.type,
          bookingId: booking.id,
          transportCost: toTransportDto(cost),
          budgetEntry: null,
        };
      }
      const entry = await this.entries.create({
        ...linked,
        dayId,
        category: BudgetCategory.Accommodation,
        amountMinor: booking.totalMinor,
        currency: booking.currency,
        note: hotelNote(booking),
      });
      return {
        type: dto.type,
        bookingId: booking.id,
        transportCost: null,
        budgetEntry: toEntryDto(entry),
      };
    } catch (error) {
      // Two requests linking the same booking at once: the unique index lets only one through.
      if ((error as { code?: number }).code === 11000) throw alreadyLinked();
      throw error;
    }
  }

  /** ITN-14: the itinerary's budget entries, oldest first, 10 per page (GEN-05). Same read access as the summary. */
  async listEntries(
    user: AuthUser,
    itineraryId: string,
    page: number,
  ): Promise<Page<BudgetEntryDto>> {
    const itinerary = await this.loadViewable(user, itineraryId);
    const result = await paginate<BudgetEntry, EntryLike>(
      this.entries,
      { itineraryId: itinerary._id },
      page,
      { sort: { _id: 1 } },
    );
    return mapPage(result, toEntryDto);
  }

  /** ITN-16: the itinerary's intercity transport costs, oldest first, 10 per page (GEN-05). */
  async listTransports(
    user: AuthUser,
    itineraryId: string,
    page: number,
  ): Promise<Page<TransportCostDto>> {
    const itinerary = await this.loadViewable(user, itineraryId);
    const result = await paginate<TransportCost, TransportLike>(
      this.transports,
      { itineraryId: itinerary._id },
      page,
      { sort: { _id: 1 } },
    );
    return mapPage(result, toTransportDto);
  }

  /**
   * Totals by category and by day, converted to `target` (else the caller's preferred currency, else
   * the platform currency). Budget entries, activity costs (under ACTIVITIES) and intercity transport
   * all count. Amounts on a day that no longer exists are left out. `user` is null for a guest, who
   * sees public itineraries only (ITN-21) and gets the platform currency by default.
   */
  async summary(
    user: AuthUser | null,
    itineraryId: string,
    target?: string,
  ): Promise<BudgetSummaryDto> {
    const itinerary = await this.loadViewable(user, itineraryId);
    const currency = target ?? (await this.preferredCurrency(user));
    await this.assertCurrency(currency);

    const [entries, transports, activities] = await Promise.all([
      this.entries
        .find({ itineraryId: itinerary._id })
        .lean<EntryLike[]>()
        .exec(),
      this.transports
        .find({ itineraryId: itinerary._id })
        .lean<TransportLike[]>()
        .exec(),
      this.activities
        .find({ itineraryId: itinerary._id, costMinor: { $gt: 0 } })
        .lean<(Activity & { _id: Types.ObjectId })[]>()
        .exec(),
    ]);

    const platform = this.config.get('PLATFORM_CURRENCY', { infer: true });
    const items: BudgetItem[] = [
      ...entries.map((e) => ({
        dayId: e.dayId.toHexString(),
        category: e.category,
        amountMinor: e.amountMinor,
        currency: e.currency,
      })),
      ...activities.map((a) => ({
        dayId: a.dayId.toHexString(),
        category: BudgetCategory.Activities,
        amountMinor: a.costMinor ?? 0,
        currency: a.currency ?? platform,
      })),
      ...transports.map((t) => ({
        dayId: t.dayId.toHexString(),
        category: INTERCITY_TRANSPORT,
        amountMinor: t.amountMinor,
        currency: t.currency,
      })),
    ];

    const days = [...itinerary.days].sort((a, b) => a.order - b.order);
    const byDay = new Map<string, DayTotalDto>(
      days.map((d) => [
        d._id.toHexString(),
        {
          dayId: d._id.toHexString(),
          order: d.order,
          date: itineraryDayDate(itinerary.startDate, d.order),
          cityId: d.cityId,
          byCategory: emptyByCategory(),
          totalMinor: 0,
        },
      ]),
    );
    const byCategory = emptyByCategory();
    const rates = new Map<string, RateUsedDto>();
    let totalMinor = 0;

    for (const group of groupBudgetItems(items)) {
      const day = byDay.get(group.dayId);
      if (!day || group.amountMinor === 0) continue;
      let converted = group.amountMinor;
      if (group.currency !== currency) {
        const result = await this.currency.convert(
          group.amountMinor,
          group.currency,
          currency,
        );
        converted = result.amountMinor;
        rates.set(group.currency, {
          from: group.currency,
          rate: result.rate,
          rateDate: result.rateDate,
        });
      }
      day.byCategory[group.category] += converted;
      day.totalMinor += converted;
      byCategory[group.category] += converted;
      totalMinor += converted;
    }

    const rateList = [...rates.values()].sort((a, b) =>
      a.from.localeCompare(b.from),
    );
    return {
      itineraryId: itinerary._id.toHexString(),
      currency,
      totalMinor,
      byCategory,
      byDay: [...byDay.values()],
      byCityGroup: cityGroupTotals([...byDay.values()]),
      rateDate: rateList.length
        ? rateList.map((r) => r.rateDate).sort()[0]
        : null,
      rates: rateList,
    };
  }

  /** The caller's own itinerary; anyone else gets 404, like an unknown id (ACC-11). */
  private async loadOwned(
    user: AuthUser,
    itineraryId: string,
    notFoundMessage = ITINERARY_NOT_FOUND,
  ): Promise<ItineraryLike> {
    const itinerary = await this.itineraries
      .findById(itineraryId)
      .lean<ItineraryLike>()
      .exec();
    if (!itinerary || !isOwner(user, itinerary.ownerId)) {
      throw notFound(notFoundMessage);
    }
    return itinerary;
  }

  /**
   * The owner, or anyone when the itinerary is public, not hidden (GEN-10) and its owner has not
   * deactivated their account (ACC-12): the same rule as the public itinerary pages (ITN-21).
   */
  private async loadViewable(
    user: AuthUser | null,
    itineraryId: string,
  ): Promise<ItineraryLike> {
    const itinerary = await this.itineraries
      .findById(itineraryId)
      .lean<ItineraryLike>()
      .exec();
    if (!itinerary) throw notFound(ITINERARY_NOT_FOUND);
    if (user && isOwner(user, itinerary.ownerId)) return itinerary;
    const visible =
      itinerary.visibility === ItineraryVisibility.Public &&
      itinerary.isHidden !== true;
    if (!visible) throw notFound(ITINERARY_NOT_FOUND);
    const deactivated = await this.users.deactivatedIds();
    if (deactivated.includes(itinerary.ownerId.toHexString())) {
      throw notFound(ITINERARY_NOT_FOUND);
    }
    return itinerary;
  }

  private async loadEntry(user: AuthUser, id: string): Promise<EntryLike> {
    const entry = await this.entries.findById(id).lean<EntryLike>().exec();
    if (!entry) throw notFound('Budget entry not found');
    await this.loadOwned(
      user,
      entry.itineraryId.toHexString(),
      'Budget entry not found',
    );
    return entry;
  }

  /** The day must belong to this itinerary: 404 when it is the path, 400 when it is in the body. */
  private assertDay(
    itinerary: ItineraryLike,
    dayId: string,
    field: string,
    inPath = false,
  ): void {
    if (itinerary.days.some((d) => d._id.toHexString() === dayId)) return;
    if (inPath) throw notFound('Day not found in this itinerary');
    throw new ValidationFailedException([
      { field, message: `${field} must be a day of this itinerary` },
    ]);
  }

  private async assertRoute(from: string, to: string): Promise<void> {
    const errors: { field: string; message: string }[] = [];
    const [fromCity, toCity] = await Promise.all([
      this.reference.getCity(from),
      this.reference.getCity(to),
    ]);
    if (!fromCity) {
      errors.push({ field: 'fromCityId', message: `Unknown city '${from}'` });
    }
    if (!toCity) {
      errors.push({ field: 'toCityId', message: `Unknown city '${to}'` });
    }
    if (from === to) {
      errors.push({
        field: 'toCityId',
        message: 'toCityId must differ from fromCityId',
      });
    }
    if (errors.length) throw new ValidationFailedException(errors);
  }

  /** ITN-27: the cities of a flight booking's outbound leg, from the reference airports (GEN-06). */
  private async flightRoute(
    booking: LinkableBooking,
  ): Promise<{ fromCityId: string; toCityId: string }> {
    const [from, to] = await Promise.all([
      this.reference.getAirport(booking.fromAirport ?? ''),
      this.reference.getAirport(booking.toAirport ?? ''),
    ]);
    if (!from || !to) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        "The booking's airports are not in the reference data",
      );
    }
    return { fromCityId: from.cityId, toCityId: to.cityId };
  }

  private async assertCurrency(code: string): Promise<void> {
    const supported = await this.currency.supportedCurrencies();
    if (!supported.includes(code)) {
      throw new ValidationFailedException([
        {
          field: 'currency',
          message: `currency must be a supported currency (GET /api/currencies); '${code}' is not`,
        },
      ]);
    }
  }

  private async preferredCurrency(user: AuthUser | null): Promise<string> {
    const profile = user ? await this.users.findProfile(user.id) : null;
    return (
      profile?.preferredCurrency ??
      this.config.get('PLATFORM_CURRENCY', { infer: true })
    );
  }
}

function alreadyLinked(): AppException {
  return new AppException(
    HttpStatus.CONFLICT,
    ErrorCode.BOOKING_ALREADY_LINKED,
    'This booking is already linked to this itinerary',
  );
}

/** ITN-27: a linked row's amount and currency are the booking's; delete the row to unlink it instead. */
function assertEditableAmount(
  bookingId: Types.ObjectId | null | undefined,
  dto: { amountMinor?: number; currency?: string },
): void {
  if (!bookingId) return;
  if (dto.amountMinor === undefined && dto.currency === undefined) return;
  throw new AppException(
    HttpStatus.CONFLICT,
    ErrorCode.LINKED_BOOKING_READ_ONLY,
    'The amount and currency come from the linked booking; delete this row to unlink it',
  );
}

/** ITN-27: the note of a linked hotel stay, e.g. "Nile Hotel, 3 nights (2027-03-01 to 2027-03-04)". */
function hotelNote(booking: LinkableBooking): string {
  const nights = booking.nights ?? 0;
  const note = `${booking.hotelName ?? 'Hotel'}, ${nights} night${nights === 1 ? '' : 's'} (${booking.checkIn ?? ''} to ${booking.checkOut ?? ''})`;
  return note.slice(0, 200);
}

function notFound(message: string): AppException {
  return new AppException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, message);
}

/** ITN-09: sums the already converted day totals per run of consecutive same-city days. */
function cityGroupTotals(days: DayTotalDto[]): CityGroupTotalDto[] {
  return groupConsecutiveDaysByCity(days).map((group) => {
    const byCategory = emptyByCategory();
    let totalMinor = 0;
    for (const day of group.days) {
      totalMinor += day.totalMinor;
      for (const category of SUMMARY_CATEGORIES) {
        byCategory[category] += day.byCategory[category];
      }
    }
    const first = group.days[0];
    const last = group.days[group.days.length - 1];
    return {
      cityId: group.cityId,
      fromDay: first.order,
      toDay: last.order,
      dayCount: group.days.length,
      fromDate: first.date,
      toDate: last.date,
      byCategory,
      totalMinor,
    };
  });
}

function toEntryDto(e: EntryLike): BudgetEntryDto {
  return {
    id: e._id.toHexString(),
    itineraryId: e.itineraryId.toHexString(),
    dayId: e.dayId.toHexString(),
    category: e.category,
    amountMinor: e.amountMinor,
    currency: e.currency,
    note: e.note ?? '',
    bookingId: e.bookingId ? e.bookingId.toHexString() : null,
  };
}

function toTransportDto(t: TransportLike): TransportCostDto {
  return {
    id: t._id.toHexString(),
    itineraryId: t.itineraryId.toHexString(),
    dayId: t.dayId.toHexString(),
    mode: t.mode,
    fromCityId: t.fromCityId,
    toCityId: t.toCityId,
    amountMinor: t.amountMinor,
    currency: t.currency,
    bookingId: t.bookingId ? t.bookingId.toHexString() : null,
  };
}
