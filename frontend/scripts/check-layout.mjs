/**
 * Measures two things a build must not lose, in every workspace. Needs a demo build running:
 *
 *   node scripts/check-layout.mjs [http://localhost:3000] [options]
 *
 *   --cls           only the movement of the page while it loads, each time in a new profile
 *   --overflow      only the width of the page on a phone of 390px with text at 200%
 *   --runs=3        how often each page is loaded for the movement
 *   --screen=mobile only this kind of screen for the movement
 *   --json=file     also writes every single value
 *
 * The movement is measured with a slowed processor and network, because a page that arrives in
 * one piece never shows what a late part does to the others.
 */
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const options = process.argv.slice(2);
const option = (name) =>
  options.find((text) => text.startsWith(`--${name}=`))?.slice(name.length + 3);
const origin = options.find((text) => !text.startsWith('--')) ?? 'http://localhost:3000';
const runs = Number(option('runs') ?? 3);
const only = option('screen');
const all = !options.includes('--cls') && !options.includes('--overflow');

const accounts = {
  admin: 'usr_farhana',
  leadership: 'usr_mahbub',
  teacher: 'usr_nasrin',
  examinations: 'usr_rafiq',
  student: 'usr_tahmid',
  guardian: 'usr_shirin',
  finance: 'usr_jahangir',
  inventory: 'usr_selina',
  hr: 'usr_anis',
  platform: 'usr_platform',
};
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const screens = {
  desktop: { viewport: { width: 1440, height: 900 } },
  mobile: phone,
};
const channel = process.env.PW_CHANNEL ?? 'chrome';
for (const name of Object.keys(screens)) if (only && only !== name) delete screens[name];
const browser = await chromium.launch(channel ? { channel } : {});

/** The metric as it is defined: the worst window of shifts that no input caused. */
function observe() {
  window.cls = 0;
  let first = 0;
  let last = 0;
  let sum = 0;
  new PerformanceObserver((list) => {
    for (const { value, startTime, hadRecentInput } of list.getEntries()) {
      if (hadRecentInput) continue;
      if (sum > 0 && startTime - last < 1000 && startTime - first < 5000) sum += value;
      else {
        first = startTime;
        sum = value;
      }
      last = startTime;
      window.cls = Math.max(window.cls, sum);
    }
  }).observe({ type: 'layout-shift', buffered: true });
}

async function open(screen, workspace, locale) {
  const context = await browser.newContext(screens[screen] ?? phone);
  await context.addCookies([{ name: 'zs_demo_account', value: accounts[workspace], url: origin }]);
  const page = await context.newPage();
  return { context, page, path: `/${locale}/${workspace}` };
}

/** A page that turned the account away would measure something else. */
async function settled(page, path) {
  await page.waitForLoadState('load');
  await page.waitForFunction(
    () =>
      document.querySelector('main h1') &&
      !document.querySelector('main [role=status][aria-label]'),
    null,
    { timeout: 60_000 },
  );
  if (new URL(page.url()).pathname !== path) throw new Error(`${path} led to ${page.url()}`);
}

async function movement({ screen, workspace, locale }) {
  const { context, page, path } = await open(screen, workspace, locale);
  const session = await context.newCDPSession(page);
  await session.send('Network.enable');
  await session.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: 1.6e6 / 8,
    uploadThroughput: 750e3 / 8,
  });
  await session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.addInitScript(observe);
  await page.goto(origin + path, { waitUntil: 'commit' });
  await settled(page, path);
  await page.waitForTimeout(1000);
  const value = await page.evaluate(() => window.cls);
  await context.close();
  return value;
}

async function overflow({ workspace, locale }) {
  const { context, page, path } = await open('phone', workspace, locale);
  await page.goto(origin + path);
  await settled(page, path);
  await page.evaluate(() =>
    document.documentElement.style.setProperty('font-size', '200%', 'important'),
  );
  await page.waitForTimeout(400);
  const value = await page.evaluate(() => {
    const wide = [...document.querySelectorAll('body *')].filter((node) => {
      const box = node.getBoundingClientRect();
      if (box.right <= 390.5 || box.width === 0) return false;
      for (let up = node.parentElement; up; up = up.parentElement)
        if (getComputedStyle(up).overflowX !== 'visible') return false;
      return getComputedStyle(node).position !== 'fixed';
    });
    return {
      over: document.documentElement.scrollWidth - 390,
      causes: wide
        .slice(-4)
        .map((node) => `${node.tagName}.${node.className?.baseVal ?? node.className}`),
    };
  });
  await context.close();
  return value;
}

/** Three at a time: more would compete for the processor and slow every page down. */
async function each(tasks, work) {
  const results = [];
  const queue = tasks.map((task, index) => ({ task, index }));
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift())
      results[next.index] = { ...next.task, result: await work(next.task) };
  };
  await Promise.all([worker(), worker(), worker()]);
  return results;
}

const found = {};
if (all || options.includes('--cls')) {
  const tasks = Object.keys(accounts).flatMap((workspace) =>
    Object.keys(screens).flatMap((screen) =>
      Array.from({ length: runs }, () => ({ workspace, screen, locale: 'en' })),
    ),
  );
  found.cls = await each(tasks, movement);
  for (const workspace of Object.keys(accounts))
    for (const screen of Object.keys(screens)) {
      const values = found.cls
        .filter((run) => run.workspace === workspace && run.screen === screen)
        .map(({ result }) => result.toFixed(3));
      console.warn(`CLS ${workspace.padEnd(13)} ${screen.padEnd(8)} ${values.join('  ')}`);
    }
}
if (all || options.includes('--overflow')) {
  const tasks = Object.keys(accounts).flatMap((workspace) =>
    ['en', 'bn'].map((locale) => ({ workspace, locale })),
  );
  found.overflow = await each(tasks, overflow);
  for (const { workspace, locale, result } of found.overflow)
    console.warn(
      `200% ${workspace.padEnd(13)} ${locale} ${String(result.over).padStart(4)}px  ${result.causes.join(' | ').slice(0, 400)}`,
    );
}
await browser.close();
if (option('json')) writeFileSync(option('json'), `${JSON.stringify(found, null, 2)}\n`);

const worst = Math.max(0, ...(found.cls ?? []).map(({ result }) => result));
const widest = Math.max(0, ...(found.overflow ?? []).map(({ result }) => result.over));
if (worst > 0.1 || widest > 0) {
  console.error(`Worst CLS ${worst.toFixed(3)}, widest overflow ${widest}px`);
  process.exitCode = 1;
}
