import { expect, type BrowserContext, type Page } from '@playwright/test';

interface DemoState {
  account?: string;
  tenant?: string;
  network?: string;
}

const url = 'http://localhost:3000';

export async function useDemo(context: BrowserContext, { account, tenant, network }: DemoState) {
  const values = { zs_demo_account: account, zs_demo_tenant: tenant, zs_demo_network: network };
  await context.addCookies(
    Object.entries(values).flatMap(([name, value]) => (value ? [{ name, value, url }] : [])),
  );
}

export const horizontalOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/** Opens a page and waits for its data, which also means its buttons respond. */
export async function openReady(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('main')).toBeVisible();
  await expect(page.locator('main [role="status"][aria-label]')).toHaveCount(0);
}
