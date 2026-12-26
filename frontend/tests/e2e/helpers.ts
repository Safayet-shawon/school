import { expect, type BrowserContext, type Page } from '@playwright/test';

interface DemoState {
  account?: string;
  tenant?: string;
  network?: string;
}

const url = 'http://localhost:3000';

export async function setDemo(context: BrowserContext, { account, tenant, network }: DemoState) {
  const values = { zs_demo_account: account, zs_demo_tenant: tenant, zs_demo_network: network };
  await context.addCookies(
    Object.entries(values).flatMap(([name, value]) => (value ? [{ name, value, url }] : [])),
  );
}

/** Measured once the page has settled. Some parts are drawn again just after a change of width. */
export async function horizontalOverflow(page: Page) {
  await page.waitForTimeout(250);
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

/**
 * Opens a page and waits until its data is there and its buttons respond. The
 * server sends the data as finished HTML, so seeing it is not enough.
 */
export async function openReady(page: Page, path: string) {
  await page.goto(path);
  await responds(page);
  await expect(page.locator('main [role="status"][aria-label]')).toHaveCount(0);
}

export async function responds(page: Page) {
  await page.waitForFunction(() => {
    const controls = [...document.querySelectorAll('header button, main button')];
    return (
      controls.length > 0 &&
      controls.every((node) => Object.keys(node).some((key) => key.startsWith('__reactProps')))
    );
  });
}
