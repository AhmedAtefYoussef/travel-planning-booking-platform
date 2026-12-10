import { toPrintable } from '../../common/pdf/pdf-fonts';
import { formatMinor } from '../../common/utils/money';
import type { MoneyAmount } from '../../common/contracts/services.contract';
import type { PublicItineraryDto } from './dto/search.dto';

/** Display budget (ITN-28): the whole budget in the display currency, or why it is missing. */
export interface PdfBudget {
  /** Display currency requested (or the default one). */
  currency: string;
  /** The whole budget converted to `currency`; null when an exchange rate was not available. */
  convertedMinor: number | null;
  /** Day of the oldest exchange rate used; null when nothing needed converting or no rate. */
  rateDate: string | null;
}

export interface ItineraryPdfInput {
  itinerary: PublicItineraryDto;
  /** Country names by code; a code without a name is printed as the code. */
  countryNames: ReadonlyMap<string, string>;
  budget: PdfBudget;
}

export type ItineraryPdfLineStyle =
  'title' | 'heading' | 'subheading' | 'body' | 'small' | 'gap';

export interface ItineraryPdfLine {
  style: ItineraryPdfLineStyle;
  text: string;
  /** Left indent level (0 = none). */
  indent?: number;
}

const money = (amount: MoneyAmount): string =>
  `${formatMinor(amount.amountMinor, amount.currency)} ${amount.currency}`;

const moneyList = (amounts: readonly MoneyAmount[]): string =>
  amounts.length ? amounts.map(money).join(', ') : 'none';

/** "Safe" file name part of a title: ASCII letters and digits joined by "-", at most 60 characters. */
export function slugify(title: string): string {
  const slug = title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return slug;
}

export function itineraryPdfFilename(title: string): string {
  const slug = slugify(title);
  return slug ? `itinerary-${slug}.pdf` : 'itinerary.pdf';
}

/**
 * ITN-28: everything the PDF prints, already formatted and made printable, so the renderer only lays
 * lines out. Days follow their order; activities keep the order they were added in.
 */
export function itineraryPdfLines(
  input: ItineraryPdfInput,
): ItineraryPdfLine[] {
  const { itinerary: it, countryNames, budget } = input;
  const p = toPrintable;
  const lines: ItineraryPdfLine[] = [];
  const add = (
    style: ItineraryPdfLineStyle,
    text: string,
    indent = 0,
  ): void => {
    lines.push({ style, text, indent });
  };

  add('title', p(it.title));
  add('gap', '');
  add(
    'body',
    `Countries: ${it.countries.map((c) => p(countryNames.get(c) ?? c)).join(', ')}`,
  );
  const dates =
    it.endDate && it.endDate !== it.startDate
      ? `${it.startDate} to ${it.endDate}`
      : it.startDate;
  add(
    'body',
    `Dates: ${dates} (${it.dayCount} ${it.dayCount === 1 ? 'day' : 'days'})`,
  );
  add('body', `Author: ${p(it.author.name)}`);
  if (it.clonedFrom) {
    add('small', `Based on an itinerary by ${p(it.clonedFrom.authorName)}`);
  }
  add('gap', '');

  add('heading', 'Itinerary');
  if (it.days.length === 0) {
    add('body', 'This itinerary has no days yet.');
  }
  for (const day of it.days) {
    add('gap', '');
    add(
      'subheading',
      `Day ${day.dayNumber} - ${day.date} - ${p(day.cityName ?? day.cityId)}`,
    );
    if (day.notes.trim()) add('body', p(day.notes.trim()), 1);
    if (day.activities.length === 0) {
      add('small', 'No activities planned.', 1);
    }
    for (const a of day.activities) {
      const time = a.time ? `${a.time} ` : '';
      const cost =
        a.costMinor != null && a.currency
          ? ` (${money({ currency: a.currency, amountMinor: a.costMinor })})`
          : '';
      add('body', `${time}${p(a.name)}${cost}`, 1);
      if (a.description.trim()) add('small', p(a.description.trim()), 2);
    }
  }

  add('gap', '');
  add('heading', 'Budget summary');
  if (it.cityGroups.some((g) => g.subtotals.length)) {
    for (const g of it.cityGroups) {
      const days =
        g.fromDay === g.toDay
          ? `day ${g.fromDay}`
          : `days ${g.fromDay}-${g.toDay}`;
      add(
        'body',
        `${p(g.cityName ?? g.cityId)} (${days}): ${moneyList(g.subtotals)}`,
        1,
      );
    }
  } else {
    add('body', 'No costs recorded.', 1);
  }
  add('body', `Total: ${moneyList(it.budgetTotal)}`);
  if (it.budgetTotal.length > 0) {
    if (budget.convertedMinor != null) {
      const rate = budget.rateDate
        ? `, exchange rates of ${budget.rateDate}`
        : '';
      add(
        'body',
        `Total in ${budget.currency}: ${formatMinor(budget.convertedMinor, budget.currency)} ${budget.currency}${rate}`,
      );
    } else {
      add(
        'small',
        `Note: the total in ${budget.currency} is not shown because exchange rates are unavailable right now. Amounts above are in their original currencies.`,
      );
    }
  }
  return lines;
}
