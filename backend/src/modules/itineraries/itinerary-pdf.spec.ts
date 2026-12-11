import { ItineraryVisibility } from './schemas/itinerary.schema';
import type { ItineraryDto } from './dto/itinerary.dto';
import {
  itineraryPdfFilename,
  itineraryPdfLines,
  pdfAmounts,
  UNPRINTABLE,
} from './itinerary-pdf';

const ARABIC = /[؀-ۿ]/;
const latinOnly = (text: string) => !ARABIC.test(text);

function itinerary(overrides: Partial<ItineraryDto> = {}): ItineraryDto {
  return {
    id: '6af0eaaec77901aa9f228658',
    ownerId: 'u1',
    title: 'Ten days in Egypt',
    countries: ['EG', 'AE'],
    startDate: '2027-03-01',
    endDate: '2027-03-02',
    visibility: ItineraryVisibility.Private,
    dayCount: 2,
    days: [
      {
        id: 'd1',
        dayNumber: 1,
        date: '2027-03-01',
        cityId: 'cairo',
        cityName: 'Cairo',
        notes: 'Arrive early.\n\nCheck in first.',
        activities: [
          {
            id: 'a1',
            dayId: 'd1',
            name: 'Pyramids tour',
            description: 'Guided tour of Giza.',
            time: '10:00',
            costMinor: 2500,
            currency: 'USD',
            images: [],
          },
          {
            id: 'a2',
            dayId: 'd1',
            name: 'Dinner',
            description: '',
            time: null,
            costMinor: null,
            currency: null,
            images: [],
          },
        ],
      },
      {
        id: 'd2',
        dayNumber: 2,
        date: '2027-03-02',
        cityId: 'dubai',
        cityName: null,
        notes: '',
        activities: [],
      },
    ],
    cityGroups: [
      {
        cityId: 'cairo',
        cityName: 'Cairo',
        fromDay: 1,
        toDay: 1,
        startDate: '2027-03-01',
        endDate: '2027-03-01',
        dayCount: 1,
        subtotals: [{ currency: 'USD', amountMinor: 2500 }],
      },
      {
        cityId: 'dubai',
        cityName: null,
        fromDay: 2,
        toDay: 2,
        startDate: '2027-03-02',
        endDate: '2027-03-02',
        dayCount: 1,
        subtotals: [],
      },
    ],
    clonedFrom: null,
    createdAt: new Date('2027-01-01T00:00:00Z'),
    updatedAt: new Date('2027-01-01T00:00:00Z'),
    ...overrides,
  };
}

const texts = (dto: ItineraryDto) =>
  itineraryPdfLines(dto, latinOnly, '2027-02-01')
    .filter((l) => l.style !== 'gap')
    .map((l) => l.text);

describe('Itinerary PDF lines: ITN-28', () => {
  it('ITN-28 prints the title, dates, every day with its activities, and the city budgets', () => {
    expect(texts(itinerary())).toEqual([
      'Ten days in Egypt',
      'Mon 1 Mar 2027 to Tue 2 Mar 2027 (2 days)',
      'Countries: EG, AE',
      'Day 1 · Mon 1 Mar 2027 · Cairo',
      'Arrive early.',
      'Check in first.',
      '10:00  Pyramids tour · 25.00 USD',
      'Guided tour of Giza.',
      'Dinner',
      'Day 2 · Tue 2 Mar 2027 · dubai',
      'No activities planned.',
      'Budget by city',
      'Cairo (day 1): 25.00 USD',
      'dubai (day 2): no costs',
      'Exported on Mon 1 Feb 2027.',
    ]);
  });

  it('ITN-28 handles an itinerary without days and credits the author of a clone', () => {
    expect(
      texts(
        itinerary({
          endDate: null,
          dayCount: 0,
          days: [],
          cityGroups: [],
          clonedFrom: {
            itineraryId: 'x',
            authorId: 'y',
            authorName: 'Mona Adel',
          },
        }),
      ),
    ).toEqual([
      'Ten days in Egypt',
      'Starts Mon 1 Mar 2027, no days planned yet',
      'Countries: EG, AE',
      'Based on a public itinerary by Mona Adel',
      'Exported on Mon 1 Feb 2027.',
    ]);
  });

  it('ITN-28 replaces text the font cannot print, line by line', () => {
    const dto = itinerary();
    dto.title = 'رحلة إلى مصر';
    dto.days[0].notes = 'Arrive early.\nوصول مبكر';
    const lines = texts(dto);
    expect(lines[0]).toBe(UNPRINTABLE);
    expect(lines).toContain('Arrive early.');
    expect(lines.filter((l) => l === UNPRINTABLE)).toHaveLength(2);
  });

  it('ITN-28 joins amounts in several currencies and names the file by id', () => {
    expect(
      pdfAmounts([
        { currency: 'EGP', amountMinor: 25000 },
        { currency: 'USD', amountMinor: 4000 },
      ]),
    ).toBe('250.00 EGP + 40.00 USD');
    expect(itineraryPdfFilename(itinerary())).toBe(
      'itinerary-6af0eaaec77901aa9f228658.pdf',
    );
  });
});
