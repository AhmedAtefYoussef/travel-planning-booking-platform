import { ReferenceDataService } from './reference.service';

const exec = <T>(value: T) => ({ exec: () => Promise.resolve(value) });
const lean = <T>(value: T) => ({ lean: () => exec(value) });

/** FLT-02: GET /api/airports keeps its codes and adds the city and country names. */
describe('ReferenceDataService.pageAirports (FLT-02)', () => {
  function service(cities: unknown[], countries: unknown[]) {
    const airports = {
      countDocuments: jest.fn(() => exec(2)),
      find: jest.fn(() => ({
        sort: () => ({
          skip: () => ({
            limit: () => ({
              lean: () =>
                exec([
                  {
                    iataCode: 'CAI',
                    name: 'Cairo International Airport',
                    cityId: 'cairo',
                    countryCode: 'EG',
                    timeZone: 'Africa/Cairo',
                  },
                  {
                    iataCode: 'XXX',
                    name: 'Unmapped',
                    cityId: 'nowhere',
                    countryCode: 'ZZ',
                    timeZone: 'UTC',
                  },
                ]),
            }),
          }),
        }),
      })),
    };
    const citiesModel = { find: jest.fn(() => lean(cities)) };
    const countriesModel = { find: jest.fn(() => lean(countries)) };
    return new ReferenceDataService(
      countriesModel as never,
      citiesModel as never,
      airports as never,
      {} as never,
      {} as never,
    );
  }

  it('adds cityName and countryName, null when the reference row is missing, and keeps the codes', async () => {
    const page = await service(
      [{ cityId: 'cairo', name: 'Cairo', countryCode: 'EG' }],
      [{ code: 'EG', name: 'Egypt', currency: 'EGP' }],
    ).pageAirports(1);
    expect(page.items[0]).toMatchObject({
      iataCode: 'CAI',
      cityId: 'cairo',
      countryCode: 'EG',
      cityName: 'Cairo',
      countryName: 'Egypt',
    });
    expect(page.items[1]).toMatchObject({
      cityName: null,
      countryName: null,
    });
  });
});
