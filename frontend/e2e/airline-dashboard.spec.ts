import { expect, test, type Page } from '@playwright/test';
import { signIn } from './fixtures';

const AIRLINE = {
  email: 'demo.airline@example.com',
  password: 'E2e-Demo-Pass1',
} as const;

/** A flight number no earlier run used (the e2e database lives as long as the server). */
const flightNumber = `E${String(Date.now()).slice(-6)}`;

/**
 * Waits for the page's scripts to finish loading. Acting right after `goto` can beat hydration:
 * typed values are reset and click handlers are not attached yet, which made these tests flaky.
 */
async function settled(page: Page) {
  await page.waitForLoadState('networkidle');
}

async function pickAirport(page: Page, label: string, code: string) {
  await page.getByRole('combobox', { name: new RegExp(label) }).click();
  await page.getByRole('option', { name: new RegExp(`\\(${code}\\)`) }).click();
}

async function fillFlight(
  page: Page,
  number: string,
  dep: string,
  arr: string,
) {
  await page.goto('/moderator/airline/flights/new');
  await settled(page);
  await page.getByLabel('Flight number').fill(number);
  await pickAirport(page, 'From', 'CAI');
  await pickAirport(page, 'To', 'LHR');
  await page.getByLabel('Departure').fill(dep);
  await page.getByLabel('Arrival').fill(arr);
  await page.getByRole('button', { name: 'Create flight' }).click();
}

test.describe('FE-07 airline moderator dashboard', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page.request, AIRLINE);
  });

  test('FLT-01 FLT-03: the profile and the flight list render for the moderator', async ({
    page,
  }) => {
    await page.goto('/moderator/airline');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.goto('/moderator/airline/flights');
    await expect(
      page.getByRole('heading', { name: 'Your flights' }),
    ).toBeVisible();
    await expect(
      page.getByRole('cell', { name: 'DM101' }).first(),
    ).toBeVisible();
  });

  test('FLT-03: a duplicate flight number is shown on the flight number field', async ({
    page,
  }) => {
    await fillFlight(page, 'DM101', '2028-03-15T10:00', '2028-03-15T14:00');
    await expect(page.getByText(/DM101 is already scheduled/)).toBeVisible();
    await expect(page).toHaveURL(/\/flights\/new$/);
    await expect(page.getByLabel('Flight number')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  test('FLT-08 FLT-09: baggage policy and cancellation tiers save; a repeated threshold is refused', async ({
    page,
  }) => {
    // Values differ per run: the form only saves what changed and the e2e database keeps earlier runs.
    const stamp = Date.now();
    const threshold = 100 + (stamp % 800);
    await page.goto('/moderator/airline/policies');
    await settled(page);
    await page
      .getByLabel(/^Price per extra bag/)
      .fill(String(10 + (stamp % 90)));
    await page.getByLabel('Extra bags per passenger').fill(String(stamp % 5));
    await page.getByRole('button', { name: 'Save baggage policy' }).click();
    await expect(page.getByText('Baggage policy saved')).toBeVisible();

    await page.getByRole('button', { name: 'Add tier' }).click();
    await page.getByRole('button', { name: 'Add tier' }).click();
    const days = page.getByLabel('Days before departure, at least');
    const percent = page.getByLabel('Refund (%)');
    await days.nth(-2).fill(String(threshold));
    await percent.nth(-2).fill('100');
    await days.nth(-1).fill(String(threshold));
    await percent.nth(-1).fill('50');
    await page
      .getByRole('button', { name: 'Save cancellation policy' })
      .click();
    await expect(page.getByText(/already used by another tier/)).toBeVisible();
    await days.nth(-1).fill(String(threshold + 1));
    await page
      .getByRole('button', { name: 'Save cancellation policy' })
      .click();
    await expect(page.getByText('Cancellation policy saved')).toBeVisible();
  });

  test('FLT-03: arrival before departure is refused on the arrival field', async ({
    page,
  }) => {
    await fillFlight(
      page,
      flightNumber + 'X',
      '2031-05-01T14:00',
      '2031-05-01T10:00',
    );
    await expect(page.getByLabel('Arrival')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  test('FLT-03 to FLT-06 FLT-29: create, add and edit a cabin, see bookings, cancel after confirming', async ({
    page,
  }) => {
    await fillFlight(
      page,
      flightNumber,
      '2031-05-01T10:00',
      '2031-05-01T14:00',
    );
    await expect(page).toHaveURL(/\/flights\/[a-f0-9]{24}/);
    await expect(
      page.getByRole('heading', { name: `Flight ${flightNumber}` }),
    ).toBeVisible();

    await page.getByLabel(/^Seats/).fill('120');
    await page.getByLabel(/^Fare/).fill('250');
    await page.getByRole('button', { name: 'Add cabin' }).click();
    await expect(page.getByText(/120 of 120 seats left/)).toBeVisible();

    await page.getByRole('button', { name: /Edit Economy cabin/ }).click();
    await page.getByLabel(/^Seats/).fill('150');
    await page.getByRole('button', { name: 'Save cabin' }).click();
    await expect(page.getByText(/150 of 150 seats left/)).toBeVisible();

    await page.getByRole('link', { name: /^Bookings/ }).click();
    await expect(page.getByText('No bookings yet')).toBeVisible();
    await expect(
      page.getByRole('button', { name: /Export passengers/ }),
    ).toBeVisible();
    await page.goto(page.url().replace(/\/bookings.*$/, ''));
    await settled(page);

    await page.getByRole('button', { name: 'Cancel flight' }).click();
    await page.getByRole('button', { name: 'Keep flight' }).click();
    await expect(
      page.getByText('Scheduled', { exact: true }).locator('visible=true'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Cancel flight' }).click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Cancel flight' })
      .click({ force: true }); // the dialog closes as soon as the cancel is done
    await expect(
      page.getByText('Cancelled', { exact: true }).locator('visible=true'),
    ).toBeVisible();
  });
});
