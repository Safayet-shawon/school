import { expect, type BrowserContext, type Page } from '@playwright/test';

interface DemoState {
  account?: string;
  tenant?: string;
  network?: string;
}

const url = `http://localhost:${process.env.PW_PORT ?? '3000'}`;

export async function setDemo(context: BrowserContext, { account, tenant, network }: DemoState) {
  const values = { zs_demo_account: account, zs_demo_tenant: tenant, zs_demo_network: network };
  await context.addCookies(
    Object.entries(values).flatMap(([name, value]) => (value ? [{ name, value, url }] : [])),
  );
}

/**
 * Measured once the page has settled. Some parts are drawn again just after a change of width.
 * A phone zooms out until everything fits, and then calls that its inner width. So the content
 * is compared with the screen itself, or the phone would never report anything.
 */
export async function horizontalOverflow(page: Page) {
  await page.waitForTimeout(250);
  const screen = page.viewportSize()?.width ?? Infinity;
  return page.evaluate(
    (width) => document.documentElement.scrollWidth - Math.min(window.innerWidth, width),
    screen,
  );
}

/**
 * Tables that are wider than the panel around them. The margin of the page can hide
 * this from the measurement above, so it is looked at separately. A plan of a room or a
 * timetable has two directions by nature: its panel says so and scrolls by itself.
 */
export function tablesTooWide(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLTableElement>('main table')]
      .filter((table) => !table.parentElement!.hasAttribute('data-scrolls-sideways'))
      .flatMap((table) => {
        const over =
          table.getBoundingClientRect().right - table.parentElement!.getBoundingClientRect().right;
        return over > 0.5 ? [`${table.caption?.textContent}: ${Math.ceil(over)}px too wide`] : [];
      }),
  );
}

/**
 * Ticks both consents on the last step of the public form, as a person does: after that
 * step has opened, one at a time. A step opens a moment after the press on "Continue".
 */
export async function giveConsents(page: Page, press: 'click' | 'tap') {
  await expect(page).toHaveURL(/step=5/);
  const boxes = page.getByRole('main').getByRole('checkbox');
  await expect(boxes).toHaveCount(2);
  for (const box of [boxes.first(), boxes.last()]) {
    await expect(box).not.toBeChecked();
    await box[press]();
    await expect(box).toBeChecked();
  }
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

/** Changes who uses this browser. The school's records stay the same. */
export async function signInAs(context: BrowserContext, account: string | null) {
  await context.clearCookies({ name: 'zs_demo_account' });
  if (account) await setDemo(context, { account });
}

/** Reads from the API as the person who is signed in. */
export async function answerOf<T = Record<string, unknown>>(page: Page, path: string) {
  const response = await page.request.get(`/api/v1${path}`);
  return { status: response.status(), body: (await response.json().catch(() => null)) as T };
}

interface Page1 {
  pageInfo: { total: number };
}

/** How many records a list has. Compared before and after something that must change nothing. */
export async function totalOf(page: Page, path: string) {
  const { status, body } = await answerOf<Page1>(page, path);
  expect(status).toBe(200);
  return body.pageInfo.total;
}

/**
 * Gives this browser its own copy of the demo records, which starts with the first
 * page. Without it, a call to the API would use a copy that other tests share.
 */
export async function ownRecords(page: Page) {
  await page.goto('/en/login');
}

/** Text at twice its size. Set on the element, because the policy of the page refuses a style sheet. */
export async function doubleText(page: Page) {
  await page.evaluate(() =>
    document.documentElement.style.setProperty('font-size', '200%', 'important'),
  );
}

/** One account for every workspace. */
export const workspaceAccounts = [
  ['admin', 'usr_farhana'],
  ['leadership', 'usr_mahbub'],
  ['teacher', 'usr_nasrin'],
  ['examinations', 'usr_rafiq'],
  ['student', 'usr_tahmid'],
  ['guardian', 'usr_shirin'],
  ['finance', 'usr_jahangir'],
  ['inventory', 'usr_selina'],
  ['hr', 'usr_anis'],
  ['platform', 'usr_platform'],
] as const;

/** Writes down whatever the content policy of a page refused, in the page itself. */
export async function watchPolicy(page: Page) {
  const refused: string[] = [];
  await page.exposeFunction('policyRefused', (text: string) => void refused.push(text));
  await page.addInitScript(() =>
    document.addEventListener('securitypolicyviolation', (event) =>
      (window as unknown as { policyRefused: (text: string) => void }).policyRefused(
        `${event.effectiveDirective} ${event.blockedURI} ${event.sourceFile ?? ''}`,
      ),
    ),
  );
  return refused;
}

/** How far the page moved by itself while it loaded: the metric CLS. Call before the page opens. */
export async function watchMovement(page: Page) {
  await page.addInitScript(() => {
    const seen = { cls: 0, first: 0, last: 0, sum: 0 };
    (window as unknown as { movement: typeof seen }).movement = seen;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const { value, startTime, hadRecentInput } = entry as PerformanceEntry & {
          value: number;
          hadRecentInput: boolean;
        };
        if (hadRecentInput) continue;
        const goesOn = startTime - seen.last < 1000 && startTime - seen.first < 5000;
        if (seen.sum === 0 || !goesOn) Object.assign(seen, { first: startTime, sum: 0 });
        seen.sum += value;
        seen.last = startTime;
        seen.cls = Math.max(seen.cls, seen.sum);
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
  return () =>
    page.evaluate(() => (window as unknown as { movement: { cls: number } }).movement.cls);
}
