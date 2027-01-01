/**
 * Lab measurement on a simulated phone: 390 x 844, 4x slower processor,
 * 1.6 Mbit/s down, 750 kbit/s up, 150 ms delay. Needs a production build running:
 *
 *   node scripts/measure.mjs [http://localhost:3000] [options]
 *
 *   --only=/en/student,/bn/login   these pages instead of the representative ones
 *   --all                          every page in the list below
 *   --runs=3                       how often each page is visited. The median is reported
 *   --quiet=10                     waits before each visit until this computer has little else to
 *                                  do, at most this many minutes for the whole run
 *   --json=file.json               also writes every single visit, to compare two builds
 *
 * Every run is a cold visit in a new browser profile and then a warm one in the same profile,
 * with the files of the first in its cache. Visits follow one another, because two at a time
 * would share the processor and slow each other down.
 *
 * These are figures of a laboratory: one computer, one imitated phone, no real network. Core Web
 * Vitals are what real visitors experience, at the 75th percentile of many visits. They cannot be
 * read off here. "INP" below is the slowest of the few taps of this script, not the real metric.
 */
import { writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { chromium } from '@playwright/test';

const options = process.argv.slice(2);
const option = (name) =>
  options.find((text) => text.startsWith(`--${name}=`))?.slice(name.length + 3);
const origin = options.find((text) => !text.startsWith('--')) ?? 'http://localhost:3000';
const only = option('only')?.split(',');
const visits = Number(option('runs') ?? 3);
if (!Number.isInteger(visits) || visits < 1) throw new Error('--runs needs a whole number from 1.');

/** What one run measures without other wishes: one page or two of every kind of work. */
const representative = [
  '/en/login',
  '/bn/login',
  '/en/admin',
  '/bn/student',
  '/en/student',
  '/en/guardian',
  '/en/teacher',
  '/en/finance',
  '/en/inventory/sell',
  '/en/hr',
];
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
    { path: `/${locale}/student`, signedIn: 'usr_tahmid', control: 'header button' },
    { path: `/${locale}/student/results`, signedIn: 'usr_tahmid', control: 'header button' },
    { path: `/${locale}/guardian`, signedIn: 'usr_shirin', control: 'header button' },
    {
      path: `/${locale}/inventory/sell`,
      signedIn: 'usr_selina',
      control: 'main ul[aria-label] button:not(:disabled)',
      ready: 'main ul[aria-label] button',
    },
    { path: `/${locale}/hr`, signedIn: 'usr_anis', control: 'header button' },
  ]),
];

const channel = process.env.PW_CHANNEL ?? 'chrome';
const browser = await chromium.launch(channel ? { channel } : {});
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

function observe() {
  const seen = { lcp: 0, element: '', cls: 0, shifts: 0, inp: 0 };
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
  // As the metric is defined: shifts right after an input do not count, the others are added up
  // in windows of at most 5 seconds without a pause of a second, and the worst window counts.
  let first = 0;
  let last = 0;
  let sum = 0;
  watch('layout-shift', ({ value, startTime, hadRecentInput }) => {
    if (hadRecentInput) return;
    if (sum > 0 && startTime - last < 1000 && startTime - first < 5000) sum += value;
    else {
      first = startTime;
      sum = value;
    }
    last = startTime;
    seen.shifts += 1;
    seen.cls = Math.max(seen.cls, sum);
  });
  watch(
    'event',
    (entry) => {
      if (entry.interactionId) seen.inp = Math.max(seen.inp, entry.duration);
    },
    { durationThreshold: 16 },
  );
}

/** True once React has taken over the control, so a tap does something. */
const responds = (selector) => {
  const node = document.querySelectorAll(selector)[selector.includes('pressed') ? 1 : 0];
  return Boolean(node && Object.keys(node).some((key) => key.startsWith('__reactProps')));
};

/** One visit in a tab of its own. The browser profile decides whether it is a cold or a warm one. */
async function visit(
  context,
  {
    path,
    signedIn,
    control: named,
    ready = 'main h2, main h3, main table, main [data-register-row]',
  },
) {
  const page = await context.newPage();
  const session = await context.newCDPSession(page);
  const kinds = {};
  const bytes = {};
  const files = {};
  session.on('Network.responseReceived', (event) => (kinds[event.requestId] = event.type));
  session.on('Network.loadingFinished', (event) => {
    const kind = kinds[event.requestId] ?? 'Other';
    bytes[kind] = (bytes[kind] ?? 0) + event.encodedDataLength / 1024;
    files[kind] = (files[kind] ?? 0) + 1;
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
  // Before the tap, because a tap ends the search for the largest element.
  const { lcp, element, ...times } = await page.evaluate(() => {
    const [navigation] = performance.getEntriesByType('navigation');
    return {
      lcp: window.seen.lcp,
      element: window.seen.element,
      fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0,
      ttfb: navigation.responseStart,
      load: navigation.loadEventEnd,
    };
  });
  const loaded = { bytes: { ...bytes }, files: { ...files } };
  await page
    .locator(control)
    .filter({ visible: true })
    .nth(control.includes('pressed') ? 1 : 0)
    .tap();
  await page.waitForTimeout(700);
  const { cls, shifts, inp } = await page.evaluate(() => window.seen);
  await page.close();
  return { lcp, element, ...times, data, usable, cls, shifts, inp, ...loaded };
}

/** How much of the processors other work takes, from 0 to 1, looked at for a moment. */
async function busy(moment = 1500) {
  const sum = () =>
    cpus().reduce(
      (all, { times }) => {
        const spent = Object.values(times).reduce((a, b) => a + b, 0);
        return { idle: all.idle + times.idle, spent: all.spent + spent };
      },
      { idle: 0, spent: 0 },
    );
  const before = sum();
  await new Promise((done) => setTimeout(done, moment));
  const after = sum();
  return 1 - (after.idle - before.idle) / (after.spent - before.spent);
}

const patience = Number(option('quiet') ?? 0) * 60_000;
const began = Date.now();

/** Other work on the computer makes every figure worse, so it is waited for and written down. */
async function calm() {
  let now = await busy();
  while (now > 0.3 && Date.now() - began < patience) now = await busy(3000);
  return now;
}

/** A cold visit and then a warm one, in a browser profile nobody has used before. */
async function pair(target) {
  const load = await calm();
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  if (target.signedIn) {
    const value = target.signedIn === true ? 'usr_farhana' : target.signedIn;
    await context.addCookies([{ name: 'zs_demo_account', value, url: origin }]);
  }
  try {
    return { load, cold: await visit(context, target), warm: await visit(context, target) };
  } finally {
    await context.close();
  }
}

const total = (numbers) => Object.values(numbers).reduce((sum, value) => sum + value, 0);
const wanted = ({ path }) =>
  options.includes('--all') || (only ? only.includes(path) : representative.includes(path));
const unknown = only?.filter((path) => !pages.some((page) => page.path === path)) ?? [];
if (unknown.length > 0) throw new Error(`Not in the list of pages: ${unknown.join(', ')}`);

const results = [];
for (const target of pages.filter(wanted)) {
  const runs = [];
  for (let index = 0; index < visits; index += 1) runs.push(await pair(target));
  for (const kind of ['cold', 'warm']) {
    const of = (pick) => median(runs.map((run) => pick(run[kind])));
    const seconds = (pick) => `${(of(pick) / 1000).toFixed(2)}s`;
    const size = (type) => `${of((run) => run.bytes[type] ?? 0).toFixed(0)}KB`;
    console.warn(
      [
        `${target.path} ${kind}`.padEnd(30),
        `TTFB ${seconds((run) => run.ttfb)}`,
        `FCP ${seconds((run) => run.fcp)}`,
        `LCP ${seconds((run) => run.lcp)}`,
        `CLS ${of((run) => run.cls).toFixed(3)}`,
        `load ${seconds((run) => run.load)}`,
        `usable ${seconds((run) => run.usable)}`,
        `INP ${of((run) => run.inp)}ms`,
        `HTML ${size('Document')} JS ${size('Script')} font ${size('Font')} CSS ${size('Stylesheet')}`,
        `files ${of((run) => total(run.files))} (JS ${of((run) => run.files.Script ?? 0)})`,
        `other work ${(median(runs.map(({ load }) => load)) * 100).toFixed(0)}%`,
        runs[0][kind].element,
      ].join('  '),
    );
  }
  results.push({ path: target.path, runs });
}
await browser.close();

const file = option('json');
if (file) writeFileSync(file, `${JSON.stringify({ origin, visits, results }, null, 2)}\n`);
