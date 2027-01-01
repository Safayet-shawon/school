import { expect, type Page } from '@playwright/test';
import { dialog, main } from './discipline-journey';

/** Fills one name in both languages. */
export async function bothNames(page: Page, group: string, en: string, bn: string) {
  const box = main(page).getByRole('group', { name: group });
  await box.getByLabel('English').fill(en);
  await box.getByLabel('Bangla').fill(bn);
}

const next = (page: Page) => main(page).getByRole('button', { name: 'Next', exact: true }).click();
const step = (page: Page, name: string) =>
  expect(main(page).getByRole('heading', { level: 2, name })).toBeFocused();

/** Opens a fictional school in five steps and ends on its page. */
export async function onboard(page: Page) {
  await bothNames(page, 'Name of the institution', 'Halda River School', 'হালদা রিভার স্কুল');
  await bothNames(page, 'Short name', 'Halda', 'হালদা');
  await bothNames(page, 'Address', 'Raozan, Chattogram', 'রাউজান, চট্টগ্রাম');
  await bothNames(page, 'First campus', 'River campus', 'নদী ক্যাম্পাস');
  await main(page).getByLabel('Web name').fill('Halda River');
  await next(page);
  await expect(main(page).getByText('Please write this in the form shown.')).toBeVisible();
  await main(page).getByLabel('Web name').fill('halda');
  await next(page);

  await step(page, 'Branding and language');
  // A colour nobody could read is refused before anything is sent.
  await main(page).locator('[name="theme.primary"]').fill('#FFEE88');
  await next(page);
  await expect(main(page).getByText(/Too light to read/)).toBeVisible();
  await main(page).locator('[name="theme.primary"]').fill('#1B5E8C');
  await next(page);

  await step(page, 'Plan and modules');
  await main(page)
    .getByRole('radio', { name: /^Standard/ })
    .click();
  await expect(main(page).getByRole('checkbox', { name: 'School administration' })).toBeChecked();
  await next(page);

  await step(page, 'Administrator');
  await bothNames(page, 'Name of the first administrator', 'Farhana Kabir', 'ফারহানা কবির');
  await main(page).getByLabel('Email address').fill('office@halda.example');
  await next(page);

  await step(page, 'Check');
  await expect(main(page).getByText('office@halda.example')).toBeVisible();
  await main(page).getByRole('button', { name: 'Start the trial' }).click();
  await expect(page).toHaveURL(/\/en\/platform\/tenants\/inst_/, { timeout: 30_000 });
  await expect(
    main(page).getByRole('heading', { level: 1, name: 'Halda River School' }),
  ).toBeVisible();
}

export async function askForState(page: Page, state: string, reason: string) {
  await main(page).getByRole('button', { name: 'Request a change of state' }).click();
  await dialog(page)
    .getByRole('radio', { name: new RegExp(`^${state}`) })
    .click();
  await dialog(page).getByLabel('Reason').fill(reason);
  await dialog(page).getByRole('button', { name: 'Send request' }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(main(page).getByText(`A change is waiting for approval: ${state}`)).toBeVisible();
}
