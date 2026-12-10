import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthUser } from '../../common/auth/auth.types';
import {
  CURRENCY_SERVICE,
  REFERENCE_SERVICE,
} from '../../common/contracts/tokens';
import type {
  CurrencyService,
  MoneyAmount,
  ReferenceService,
} from '../../common/contracts/services.contract';
import { ValidationFailedException } from '../../common/errors/app.exception';
import type { EnvironmentVariables } from '../../config/env.validation';
import { UsersService } from '../users';
import { ItinerariesService } from './itineraries.service';
import { renderItineraryPdf } from './itinerary-pdf.renderer';
import {
  itineraryPdfFilename,
  itineraryPdfLines,
  type PdfBudget,
} from './itinerary-pdf.view';
import { sumByCurrency } from './itinerary-view';
import { PublicItinerariesService } from './public-itineraries.service';

/**
 * ITN-28: the PDF of an itinerary. Access is the read rule of the public pages (owner, or anyone for a
 * public, visible itinerary: PublicItinerariesService.loadViewable), so the PDF never shows more than
 * GET /api/itineraries/:id or /public/:id. The budget is converted to the requested display currency
 * (else the caller's preferred one, else the platform currency); when an exchange rate is missing the
 * PDF is still produced, without the converted total and with a note.
 */
@Injectable()
export class ItineraryPdfService {
  private readonly logger = new Logger(ItineraryPdfService.name);

  constructor(
    private readonly itineraries: ItinerariesService,
    private readonly publicItineraries: PublicItinerariesService,
    private readonly users: UsersService,
    @Inject(REFERENCE_SERVICE) private readonly reference: ReferenceService,
    @Inject(CURRENCY_SERVICE) private readonly currency: CurrencyService,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  async render(
    user: AuthUser | undefined,
    id: string,
    requestedCurrency?: string,
  ): Promise<{ filename: string; pdf: Buffer }> {
    const itinerary = await this.publicItineraries.loadViewable(user, id);
    if (requestedCurrency) await this.assertCurrency(requestedCurrency);
    const display = requestedCurrency ?? (await this.defaultCurrency(user));

    const detail = await this.itineraries.toDetail(itinerary);
    const budgetTotal = sumByCurrency(
      detail.cityGroups.flatMap((group) => group.subtotals),
    );
    const [author, countries, budget] = await Promise.all([
      this.publicItineraries.authorOf(itinerary.ownerId),
      this.reference.getCountries(detail.countries),
      this.convert(budgetTotal, display),
    ]);
    const lines = itineraryPdfLines({
      itinerary: { ...detail, author, budgetTotal },
      countryNames: new Map(countries.map((c) => [c.code, c.name])),
      budget,
    });
    return {
      filename: itineraryPdfFilename(detail.title),
      pdf: await renderItineraryPdf(detail.title, lines),
    };
  }

  /** The whole budget in `currency`; an exchange-rate problem gives null instead of failing the PDF. */
  private async convert(
    totals: readonly MoneyAmount[],
    currency: string,
  ): Promise<PdfBudget> {
    let convertedMinor = 0;
    let rateDate: string | null = null;
    try {
      for (const total of totals) {
        if (total.currency === currency) {
          convertedMinor += total.amountMinor;
          continue;
        }
        const result = await this.currency.convert(
          total.amountMinor,
          total.currency,
          currency,
        );
        convertedMinor += result.amountMinor;
        if (rateDate === null || result.rateDate < rateDate) {
          rateDate = result.rateDate;
        }
      }
    } catch (err) {
      this.logger.warn(
        `PDF without converted total (${currency}): ${err instanceof Error ? err.message : String(err)}`,
      );
      return { currency, convertedMinor: null, rateDate: null };
    }
    return { currency, convertedMinor, rateDate };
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

  /** The viewer's preferred currency (ACC-09) when signed in, else the platform currency. */
  private async defaultCurrency(user: AuthUser | undefined): Promise<string> {
    const profile = user ? await this.users.findProfile(user.id) : null;
    return (
      profile?.preferredCurrency ??
      this.config.get('PLATFORM_CURRENCY', { infer: true })
    );
  }
}
