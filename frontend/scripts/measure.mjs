/**
 * Lab measurement on a simulated phone: 390 x 844, 4x slower processor,
 * 1.6 Mbit/s down, 750 kbit/s up, 150 ms delay. Median of three fresh visits,
 * one at a time. Needs a production build running:
 *
 *   node scripts/measure.mjs [http://localhost:3000]
 */
import { chromium } from '@playwright/test';

const origin = process.argv[2] ?? 'http://localhost:3000';
// A third argument measures one page only, for example /en/admin/classes.
const pages = [
  { path: '/en/login' },
  { path: '/bn/login' },
  { path: '/en/admin', signedIn: true },
  { path: '/bn/admin', signedIn: true },
  { path: '/en/admin/classes', signedIn: true },
  { path: '/bn/admin/people', signedIn: true },
  { path: '/en/admission/apply', control: 'main button' },
  { path: '/bn/admission/apply', control: 'main button' },
  { path: '/en/admin/students', signedIn: true },
  { path: '/bn/admin/students', signedIn: true },
  { path: '/en/admin/students/std_rajarbag_tahmid', signedIn: true },
  { path: '/bn/admin/students/std_rajarbag_tahmid', signedIn: true },
  { path: '/en/admin/academics', signedIn: true },
  { path: '/bn/admin/academics', signedIn: true },
  { path: '/en/admin/timetables/routine-c11-a-1', signedIn: true },
  { path: '/bn/admin/timetables/routine-c11-a-1', signedIn: true },
  { path: '/en/admin/routines', signedIn: true },
  { path: '/bn/admin/routines', signedIn: true },
  { path: '/en/teacher', signedIn: 'usr_nasrin', control: 'main a' },
  { path: '/bn/teacher', signedIn: 'usr_nasrin', control: 'main a' },
  {
    path: '/en/teacher/attendance/2026-11-17~routine-c9-b-2~c9-b-2-5',
    signedIn: 'usr_nasrin',
    control: 'main [data-status]',
  },
  {
    path: '/bn/teacher/attendance/2026-11-17~routine-c9-b-2~c9-b-2-5',
    signedIn: 'usr_nasrin',
    control: 'main [data-status]',
  },
  ...['/en/teacher', '/bn/teacher', '/en/leadership'].map((workspace) => ({
    path: `${workspace}/discipline`,
    signedIn: workspace.endsWith('teacher') ? 'usr_nasrin' : 'usr_mahbub',
    control: 'main button',
    ready: 'main a[href*="/discipline/dcs_"]',
  })),
  ...['en', 'bn'].flatMap((locale) => [
    { path: `/${locale}/finance`, signedIn: 'usr_jahangir', control: 'main a' },
    { path: `/${locale}/examinations`, signedIn: 'usr_rafiq', control: 'main a' },
    {
      path: `/${locale}/teacher/examinations/marks/mrk_exm_model_sub_model_c9_mathematics_c9-b`,
      signedIn: 'usr_nasrin',
      control: 'main input',
      ready: 'main input',
    },
  ]),
];
const visits = 3;

const channel = process.env.PW_CHANNEL ?? 'chrome';
const browser = await chromium.launch(channel ? { channel } : {});
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

function observe() {
  const seen = { lcp: 0, element: '', cls: 0, tap: 0 };
  window.seen = seen;
  const watch = (type, each, options) =>
    new PerformanceObserver((list) => list.getEntries().forEach(each)).observe({
      type,
      buffered: true,
      ...options,
    });
  watch('largest-contentful-paint', (entry) => {
    seen.lcp = entry.startTime;
    seen.element = `${entry.element?.tagName} "${(entry.element?.textContent ?? '').slice(0, 40)}"`;
  });
  watch('layout-shift', (entry) => (seen.cls += entry.value));
  watch(
    'event',
    (entry) => {
      if (entry.interactionId) seen.tap = Math.max(seen.tap, entry.duration);
    },
    { durationThreshold: 16 },
  );
}

/** True once React has taken over the control, so a tap does something. */
const responds = (selector) => {
  const node = document.querySelectorAll(selector)[selector.includes('pressed') ? 1 : 0];
  return Boolean(node && Object.keys(node).some((key) => key.startsWith('__reactProps')));
};

async function visit({
  path,
  signedIn,
  control: named,
  ready = 'main h2, main h3, main table, main [data-register-row]',
}) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  if (signedIn) {
    await context.addCookies([
      {
        name: 'zs_demo_account',
        value: signedIn === true ? 'usr_farhana' : signedIn,
        url: origin,
      },
    ]);
  }
  const page = await context.newPage();
  const session = await context.newCDPSession(page);
  const kinds = {};
  const bytes = {};
  session.on('Network.responseReceived', (event) => (kinds[event.requestId] = event.type));
  session.on('Network.loadingFinished', (event) => {
    const kind = kinds[event.requestId];
    bytes[kind] = (bytes[kind] ?? 0) + event.encodedDataLength / 1024;
  });
  await session.send('Network.enable');
  await session.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: 1.6e6 / 8,
    uploadThroughput: 750e3 / 8,
  });
  await session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.addInitScript(observe);

  const start = Date.now();
  const usual = signedIn ? 'main button:not(:disabled)' : 'form button[type=button]';
  const control = named ?? (path.endsWith('/admin') ? 'main button[aria-pressed]' : usual);
  await page.goto(origin + path, { waitUntil: 'commit' });
  if (signedIn) {
    await page.waitForFunction(
      (selector) =>
        document.querySelector(selector) &&
        !document.querySelector('main [role=status][aria-label]'),
      ready,
      { timeout: 60_000 },
    );
  }
  const data = Date.now() - start;
  await page.waitForFunction(responds, control, { timeout: 60_000, polling: 50 });
  const usable = Date.now() - start;
  await page.waitForLoadState('load');
  await page.waitForTimeout(1500);
  const seen = await page.evaluate(() => ({
    ...window.seen,
    fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0,
  }));
  await page
    .locator(control)
    .filter({ visible: true })
    .nth(control.includes('pressed') ? 1 : 0)
    .tap();
  await page.waitForTimeout(500);
  const tap = await page.evaluate(() => window.seen.tap);
  await context.close();
  return { ...seen, tap, data, usable, bytes };
}

for (const target of pages.filter(({ path }) => !process.argv[3] || path === process.argv[3])) {
  const runs = [];
  for (let index = 0; index < visits; index += 1) runs.push(await visit(target));
  const of = (pick) => median(runs.map(pick));
  const seconds = (pick) => `${(of(pick) / 1000).toFixed(2)}s`;
  const size = (kind) => `${of((run) => run.bytes[kind] ?? 0).toFixed(0)}KB`;
  console.warn(
    [
      target.path.padEnd(10),
      `FCP ${seconds((run) => run.fcp)}`,
      `LCP ${seconds((run) => run.lcp)}`,
      `CLS ${of((run) => run.cls).toFixed(3)}`,
      `data ${seconds((run) => run.data)}`,
      `usable ${seconds((run) => run.usable)}`,
      `tap ${of((run) => run.tap)}ms`,
      `HTML ${size('Document')} JS ${size('Script')} font ${size('Font')} CSS ${size('Stylesheet')}`,
      runs[0].element,
    ].join('  '),
  );
}
await browser.close();
