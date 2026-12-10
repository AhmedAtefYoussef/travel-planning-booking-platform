import { pdfText } from '../../../test/support/pdf-text';
import type { PublicItineraryDto } from './dto/search.dto';
import { ItineraryVisibility } from './schemas/itinerary.schema';
import { renderItineraryPdf } from './itinerary-pdf.renderer';
import {
  itineraryPdfFilename,
  itineraryPdfLines,
  slugify,
  type ItineraryPdfInput,
} from './itinerary-pdf.view';

const itinerary = (
  over: Partial<PublicItineraryDto> = {},
): PublicItineraryDto => ({
  id: 'i1',
  ownerId: 'u1',
  title: 'Ten days in Egypt',
  countries: ['EG'],
  startDate: '2027-03-01',
  endDate: '2027-03-02',
  visibility: ItineraryVisibility.Public,
  dayCount: 2,
  days: [
    {
      id: 'd1',
      dayNumber: 1,
      date: '2027-03-01',
      cityId: 'cairo',
      cityName: 'Cairo',
      notes: 'Arrive late',
      activities: [
        {
          id: 'a1',
          dayId: 'd1',
          name: 'Pyramids tour',
          description: 'Guided visit',
          time: '09:30',
          costMinor: 150000,
          currency: 'EGP',
          images: [],
        },
      ],
    },
    {
      id: 'd2',
      dayNumber: 2,
      date: '2027-03-02',
      cityId: 'cairo',
      cityName: 'Cairo',
      notes: '',
      activities: [],
    },
  ],
  cityGroups: [
    {
      cityId: 'cairo',
      cityName: 'Cairo',
      fromDay: 1,
      toDay: 2,
      startDate: '2027-03-01',
      endDate: '2027-03-02',
      dayCount: 2,
      subtotals: [
        { currency: 'EGP', amountMinor: 150000 },
        { currency: 'USD', amountMinor: 2500 },
      ],
    },
  ],
  clonedFrom: null,
  createdAt: new Date('2027-01-01T00:00:00Z'),
  updatedAt: new Date('2027-01-02T00:00:00Z'),
  author: { id: 'u1', name: 'Mona Adel' },
  budgetTotal: [
    { currency: 'EGP', amountMinor: 150000 },
    { currency: 'USD', amountMinor: 2500 },
  ],
  ...over,
});

const input = (over: Partial<ItineraryPdfInput> = {}): ItineraryPdfInput => ({
  itinerary: itinerary(),
  countryNames: new Map([['EG', 'Egypt']]),
  budget: { currency: 'EUR', convertedMinor: 5000, rateDate: '2027-02-01' },
  ...over,
});

const texts = (i: ItineraryPdfInput) => itineraryPdfLines(i).map((l) => l.text);

describe('Itinerary PDF view (unit): ITN-28', () => {
  it('ITN-28 prints title, countries, dates, author, days, activities and the budget', () => {
    const lines = texts(input());
    expect(lines).toContain('Ten days in Egypt');
    expect(lines).toContain('Countries: Egypt');
    expect(lines).toContain('Dates: 2027-03-01 to 2027-03-02 (2 days)');
    expect(lines).toContain('Author: Mona Adel');
    expect(lines).toContain('Day 1 - 2027-03-01 - Cairo');
    expect(lines).toContain('Arrive late');
    expect(lines).toContain('09:30 Pyramids tour (1500.00 EGP)');
    expect(lines).toContain('Guided visit');
    expect(lines).toContain('Day 2 - 2027-03-02 - Cairo');
    expect(lines).toContain('Cairo (days 1-2): 1500.00 EGP, 25.00 USD');
    expect(lines).toContain('Total: 1500.00 EGP, 25.00 USD');
    expect(lines).toContain(
      'Total in EUR: 50.00 EUR, exchange rates of 2027-02-01',
    );
  });

  it('ITN-28 omits the converted total with a note when rates are unavailable', () => {
    const lines = texts(
      input({
        budget: { currency: 'EUR', convertedMinor: null, rateDate: null },
      }),
    );
    expect(lines.some((l) => l.startsWith('Total in EUR'))).toBe(false);
    expect(lines.some((l) => /exchange rates are unavailable/.test(l))).toBe(
      true,
    );
  });

  it('ITN-28 handles an empty itinerary and replaces unprintable text', () => {
    const lines = texts(
      input({
        itinerary: itinerary({
          title: 'رحلة Trip',
          days: [],
          dayCount: 0,
          endDate: null,
          cityGroups: [],
          budgetTotal: [],
        }),
      }),
    );
    expect(lines[0]).toBe('???? Trip');
    expect(lines).toContain('This itinerary has no days yet.');
    expect(lines).toContain('No costs recorded.');
    expect(lines).toContain('Dates: 2027-03-01 (0 days)');
    expect(lines.some((l) => l.startsWith('Total in'))).toBe(false);
  });

  it('ITN-28 slugifies the file name safely', () => {
    expect(slugify('Ten days in Egypt!')).toBe('ten-days-in-egypt');
    expect(slugify('Łódź & "Café"/..\\x')).toBe('odz-cafe-x');
    expect(slugify('رحلة')).toBe('');
    expect(itineraryPdfFilename('رحلة')).toBe('itinerary.pdf');
    expect(slugify('a'.repeat(100))).toHaveLength(60);
    expect(itineraryPdfFilename('Cairo trip')).toBe('itinerary-cairo-trip.pdf');
  });

  it('ITN-28 renders a PDF whose text matches the view', async () => {
    const view = input();
    const pdf = await renderItineraryPdf(
      view.itinerary.title,
      itineraryPdfLines(view),
    );
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    const text = pdfText(pdf);
    expect(text).toContain('Ten days in Egypt');
    expect(text).toContain('09:30 Pyramids tour (1500.00 EGP)');
    expect(text).toContain('Total in EUR: 50.00 EUR');
  });

  it('ITN-28 spills a long itinerary onto more pages', async () => {
    const many = Array.from({ length: 80 }, (_, i) => ({
      style: 'body' as const,
      text: `Line ${i}`,
    }));
    const pdf = await renderItineraryPdf('Long', many);
    const pages = pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? [];
    expect(pages.length).toBeGreaterThan(1);
  });
});
