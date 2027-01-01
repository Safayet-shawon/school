import { expect, type Page } from '@playwright/test';
import type { AssetDetail, AssetPage } from '@/api/types';
import { dialog, main } from './discipline-journey';
import { answerOf } from './helpers';

export const seeded = (key: string) => `ast_rajarbag_${key}`;

/** Opens a form of the page, fills it in and waits until it is saved. */
export async function fillIn(
  page: Page,
  open: string | RegExp,
  submit: string,
  fill: () => Promise<void>,
) {
  await main(page).getByRole('button', { name: open }).first().click();
  await expect(dialog(page)).toBeVisible();
  await fill();
  await dialog(page).getByRole('button', { name: submit, exact: true }).click();
  await expect(dialog(page)).toBeHidden();
}

export async function assetOf(page: Page, id: string) {
  const { status, body } = await answerOf<AssetDetail>(page, `/assets/records/${id}`);
  expect(status).toBe(200);
  return body;
}

export async function newest(page: Page) {
  const { body } = await answerOf<AssetPage>(page, '/assets/records?sort=newest&pageSize=5');
  return body.items;
}
