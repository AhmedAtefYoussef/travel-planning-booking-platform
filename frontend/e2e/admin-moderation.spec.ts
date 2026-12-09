import { expect, test, type APIRequestContext } from '@playwright/test';
import { ADMIN, PASSWORD, register } from './accounts';
import { signIn } from './fixtures';

/** A public itinerary of its own user, reported by a second user; returns the itinerary id. */
async function reportedItinerary(
  playwright: {
    request: { newContext: (o: object) => Promise<APIRequestContext> };
  },
  baseURL: string | undefined,
  label: string,
): Promise<string> {
  const owner = await playwright.request.newContext({ baseURL });
  const { email } = await register(owner, `${label}-owner`);
  await signIn(owner, { email, password: PASSWORD });
  const created = await owner.post('/api/itineraries', {
    data: {
      title: `Moderation ${label}`,
      countries: ['EG'],
      startDate: '2028-05-01',
      visibility: 'PUBLIC',
    },
  });
  expect(created.status(), await created.text()).toBe(201);
  const { id } = (await created.json()) as { id: string };

  const reporter = await playwright.request.newContext({ baseURL });
  const { email: reporterEmail } = await register(
    reporter,
    `${label}-reporter`,
  );
  await signIn(reporter, { email: reporterEmail, password: PASSWORD });
  const report = await reporter.post('/api/reports', {
    data: {
      targetType: 'ITINERARY',
      targetId: id,
      reason: `Spam in ${label}`,
    },
  });
  expect(report.status(), await report.text()).toBe(201);
  await owner.dispose();
  await reporter.dispose();
  return id;
}

test.describe('GEN-10 admin reports: dismiss, hide, delete with confirmation', () => {
  test('an admin dismisses one report and hides the content of another', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const dismissId = await reportedItinerary(playwright, baseURL, 'dismiss');
    const hideId = await reportedItinerary(playwright, baseURL, 'hide');

    await signIn(page.request, ADMIN);
    await page.goto('/admin/reports');
    await expect(page.getByRole('heading', { name: 'Reports' })).toBeVisible();

    const dismissRow = page.getByRole('row').filter({ hasText: dismissId });
    await expect(dismissRow).toContainText('Spam in dismiss');
    await dismissRow
      .getByRole('button', { name: 'Dismiss: itinerary report' })
      .click();
    // Nothing happens before the confirmation.
    const dismissDialog = page.getByRole('alertdialog');
    await expect(dismissDialog).toContainText('Dismiss this report?');
    await dismissDialog.getByRole('button', { name: 'Dismiss' }).click();
    await expect(page.getByText('Report dismissed.')).toBeVisible();
    await expect(
      page.getByRole('row').filter({ hasText: dismissId }),
    ).toHaveCount(0);

    const hideRow = page.getByRole('row').filter({ hasText: hideId });
    await hideRow
      .getByRole('button', { name: 'Hide content: itinerary report' })
      .click();
    const hideDialog = page.getByRole('alertdialog');
    await expect(hideDialog).toContainText('Hide the reported content?');
    await hideDialog.getByLabel('Note (optional)').fill('Confirmed spam');
    await hideDialog.getByRole('button', { name: 'Hide content' }).click();
    await expect(page.getByText(/Content hidden\./)).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: hideId })).toHaveCount(
      0,
    );

    // The resolved reports are still listed under the other statuses, with the note.
    await page.goto('/admin/reports?status=HIDDEN');
    await expect(
      page.getByRole('row').filter({ hasText: hideId }),
    ).toContainText('Confirmed spam');
  });

  test('a traveller cannot open the reports page (ACC-11)', async ({
    page,
  }) => {
    await signIn(page.request);
    const res = await page.goto('/admin/reports');
    expect(res?.status()).toBe(404);
  });
});
