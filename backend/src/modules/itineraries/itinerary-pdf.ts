import { DateTime } from 'luxon';
import type { PdfLine } from '../../common/pdf/text-pdf';
import { formatMinor } from '../../common/utils/money';
import type { ItineraryDto, MoneyAmountDto } from './dto/itinerary.dto';

/** Shown instead of text the PDF font cannot print (e.g. Arabic, which pdfkit cannot shape). */
export const UNPRINTABLE =
  '(not shown here: this text uses a script the PDF cannot display; see the itinerary page)';

/** "2027-03-01" -> "Mon 1 Mar 2027" (calendar dates, no zone). */
export function pdfDate(ymd: string): string {
  return DateTime.fromISO(ymd, { zone: 'utc' }).toFormat('ccc d LLL yyyy');
}

/** "250.00 EGP + 40.00 USD"; "no costs" for none. */
export function pdfAmounts(amounts: readonly MoneyAmountDto[]): string {
  return amounts.length === 0
    ? 'no costs'
    : amounts
        .map((a) => `${formatMinor(a.amountMinor, a.currency)} ${a.currency}`)
        .join(' + ');
}

/** ASCII attachment name; the title can hold any script, the id cannot. */
export function itineraryPdfFilename(itinerary: ItineraryDto): string {
  return `itinerary-${itinerary.id}.pdf`;
}

/**
 * ITN-28: the itinerary as styled text lines in print order: title, dates and countries, then each
 * day (date, city, notes, activities with time and cost) and the per-city budget subtotals (ITN-09).
 * Pure: the renderer lays the lines out, tests read them. User text the font cannot print is replaced
 * by UNPRINTABLE, one line at a time, so the rest of a note still prints.
 */
export function itineraryPdfLines(
  itinerary: ItineraryDto,
  canPrint: (text: string) => boolean,
  exportedOn: string,
): PdfLine[] {
  const safe = (text: string) => (canPrint(text) ? text : UNPRINTABLE);
  /** One line per non-empty source line, so long notes keep their paragraphs. */
  const paragraphs = (text: string, style: PdfLine['style']): PdfLine[] =>
    text
      .split(/\r?\n/)
      .map((line) => line.replace(/\t/g, ' ').trimEnd())
      .filter((line) => line.trim() !== '')
      .map((line) => ({ text: safe(line), style }));
  const gap: PdfLine = { text: '', style: 'gap' };
  const body = (text: string): PdfLine => ({ text, style: 'body' });
  const small = (text: string): PdfLine => ({ text, style: 'small' });
  const city = (name: string | null, id: string) =>
    name && canPrint(name) ? name : id;

  const lines: PdfLine[] = [
    { text: safe(itinerary.title), style: 'title' },
    body(
      itinerary.endDate === null
        ? `Starts ${pdfDate(itinerary.startDate)}, no days planned yet`
        : `${pdfDate(itinerary.startDate)} to ${pdfDate(itinerary.endDate)} (${itinerary.dayCount} ${itinerary.dayCount === 1 ? 'day' : 'days'})`,
    ),
    body(`Countries: ${itinerary.countries.join(', ')}`),
  ];
  if (itinerary.clonedFrom) {
    lines.push(
      small(
        `Based on a public itinerary by ${safe(itinerary.clonedFrom.authorName)}`,
      ),
    );
  }

  for (const day of itinerary.days) {
    lines.push(gap, {
      text: `Day ${day.dayNumber} · ${pdfDate(day.date)} · ${city(day.cityName, day.cityId)}`,
      style: 'heading',
    });
    lines.push(...paragraphs(day.notes, 'body'));
    if (day.activities.length === 0)
      lines.push(small('No activities planned.'));
    for (const activity of day.activities) {
      const cost =
        activity.costMinor !== null && activity.currency !== null
          ? ` · ${formatMinor(activity.costMinor, activity.currency)} ${activity.currency}`
          : '';
      lines.push({
        text: `${activity.time ? `${activity.time}  ` : ''}${safe(activity.name)}${cost}`,
        style: 'strong',
      });
      lines.push(...paragraphs(activity.description, 'small'));
    }
  }

  if (itinerary.cityGroups.length > 0) {
    lines.push(gap, { text: 'Budget by city', style: 'heading' });
    for (const group of itinerary.cityGroups) {
      const days =
        group.fromDay === group.toDay
          ? `day ${group.fromDay}`
          : `days ${group.fromDay}-${group.toDay}`;
      lines.push(
        body(
          `${city(group.cityName, group.cityId)} (${days}): ${pdfAmounts(group.subtotals)}`,
        ),
      );
    }
  }

  lines.push(gap, small(`Exported on ${pdfDate(exportedOn)}.`));
  return lines;
}
