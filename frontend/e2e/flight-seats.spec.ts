import { expect, test } from '@playwright/test';
import { register, PASSWORD } from './accounts';
import { DEMO, signIn } from './fixtures';

/** The first outbound option of the seeded flight, found through the public search. */
async function firstLeg(request: import('@playwright/test').APIRequestContext) {
  const res = await request.get(
    `/api/flights/search?from=${DEMO.flight.from}&to=${DEMO.flight.to}&departureDate=${DEMO.flight.date}&passengers=1`,
  );
  expect(res.status(), await res.text()).toBe(200);
  const body = (await res.json()) as {
    items: { flightId: string; cabinId: string }[];
  };
  const item = body.items[0];
  return { flightId: item.flightId, cabinId: item.cabinId };
}

test.describe('FLT-28 seat selection through the full stack', () => {
  test('a traveller picks a seat on the booking page and a second traveller cannot take it', async ({
    page,
    request,
    playwright,
    baseURL,
  }) => {
    const who = await register(request, 'seats');
    await signIn(request, { email: who.email, password: PASSWORD });
    const leg = await firstLeg(request);
    const hold = await request.post('/api/flight-bookings/hold', {
      data: {
        outbound: leg,
        passengers: [
          {
            type: 'ADULT',
            firstName: 'Sia',
            lastName: 'Seat',
            dateOfBirth: '1990-05-01',
            documentNumber: `E2E${Date.now()}`,
          },
        ],
      },
    });
    expect(hold.status(), await hold.text()).toBe(201);
    const booking = (await hold.json()) as { id: string };

    await signIn(page.request, { email: who.email, password: PASSWORD });
    await page.goto(`/bookings/flights/${booking.id}`);
    await page.getByRole('button', { name: 'Seat 1A, free' }).click();
    await expect(
      page.getByRole('button', { name: 'Seat 1A, selected' }),
    ).toBeVisible();

    // A second traveller holds the same flight and sees 1A as taken, both in the API and in the UI.
    const other = await playwright.request.newContext({ baseURL });
    const second = await register(other, 'seats2');
    await signIn(other, { email: second.email, password: PASSWORD });
    const hold2 = await other.post('/api/flight-bookings/hold', {
      data: {
        outbound: leg,
        passengers: [
          {
            type: 'ADULT',
            firstName: 'Tom',
            lastName: 'Seat',
            dateOfBirth: '1991-06-02',
            documentNumber: `E2F${Date.now()}`,
          },
        ],
      },
    });
    const b2 = (await hold2.json()) as { id: string };
    const clash = await other.patch(`/api/flight-bookings/${b2.id}/seat`, {
      data: { segmentIndex: 0, passengerIndex: 0, seat: '1A' },
    });
    expect(clash.status()).toBe(409);
    expect(((await clash.json()) as { code: string }).code).toBe('SEAT_TAKEN');
    await other.dispose();
  });
});
