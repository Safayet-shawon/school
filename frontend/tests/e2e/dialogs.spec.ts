import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import bn from '../../messages/academic-planning/bn.json';
import en from '../../messages/academic-planning/en.json';
import { openReady, setDemo } from './helpers';

/*
 * The forms and questions of academic planning, open. quality.spec.ts looks at the pages, but a
 * dialog is not there until somebody opens it.
 */
type Words = typeof en;
const words: Record<string, Words> = { en, bn: bn as Words };

/** A label from the message files. The name of a person or place in it may be anyone's. */
const starting = (text: string) =>
  new RegExp(
    `^${text.replace(/\{\w+\}|[.*+?^${}()|[\]\\]/g, (part) => (part.length > 1 ? '.+' : `\\${part}`))}`,
  );
const press = async (page: Page, name: string) =>
  page
    .getByRole('main')
    .getByRole('button', { name: starting(name) })
    .filter({ visible: true })
    .first()
    .click();

const dialogs: [name: string, path: string, account: string, open: (w: Words) => string][] = [
  ['period plan', '/admin/periods', 'usr_farhana', (w) => w.periods.newTemplate],
  ['availability', '/admin/periods?tab=availability', 'usr_farhana', (w) => w.periods.addTime],
  [
    'removing a time',
    '/admin/periods?tab=availability',
    'usr_farhana',
    (w) => w.periods.removeTime,
  ],
  ['school rules', '/admin/periods?tab=settings', 'usr_farhana', (w) => w.periods.changeSettings],
  ['new routine', '/admin/timetables', 'usr_farhana', (w) => w.timetables.new],
  [
    'deleting a draft',
    '/admin/timetables/routine-c11-a-1',
    'usr_farhana',
    (w) => w.builder.discard,
  ],
  ['chapter', '/admin/syllabus/syllabus-bangla-c9-1', 'usr_farhana', (w) => w.syllabus.newChapter],
  ['lesson plan', '/teacher/planning', 'usr_nasrin', (w) => w.plans.newPlan],
  ['homework', '/teacher/planning?tab=homework', 'usr_nasrin', (w) => w.plans.newHomework],
];

for (const locale of ['en', 'bn']) {
  for (const [name, path, account, open] of dialogs) {
    test(`${locale}: the dialog for ${name} is accessible and fits a phone`, async ({
      page,
      context,
    }) => {
      await setDemo(context, { account });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      for (const width of [1440, 360]) {
        await page.setViewportSize({ width, height: 800 });
        await openReady(page, `/${locale}${path}`);
        const label = open(words[locale]!);
        if (name === 'deleting a draft') {
          await page.getByRole('main').locator('[aria-haspopup=menu]').first().click();
          await page.getByRole('menuitem', { name: label }).click();
        } else {
          await press(page, label);
        }
        const dialog = page.locator('[role=dialog], [role=alertdialog]');
        await expect(dialog).toBeVisible();
        // It has a name, focus is inside, and nothing sticks out at the side.
        await expect(dialog).toHaveAccessibleName(/\S/);
        await expect
          .poll(() => dialog.evaluate((node) => node.contains(document.activeElement)))
          .toBe(true);
        // A drawer begins outside the screen, for one frame even with reduced motion.
        await dialog.evaluate((node) =>
          Promise.all(node.getAnimations().map((animation) => animation.finished)),
        );
        const box = (await dialog.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        expect(
          await dialog.evaluate((node) =>
            [node, ...node.querySelectorAll<HTMLElement>('*')]
              .filter((item) => {
                const style = getComputedStyle(item);
                const scrolls = ['auto', 'scroll'].includes(style.overflowX);
                return scrolls && item.scrollWidth > item.clientWidth + 1;
              })
              .map((item) => item.className),
          ),
          'scrolls sideways',
        ).toEqual([]);
        const { violations } = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze();
        expect(
          violations.map(({ id, nodes }) => [id, nodes.map((node) => node.html.slice(0, 160))]),
        ).toEqual([]);
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);
      }
    });
  }
}

test('every control of the builder shows where the keyboard is', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_farhana' });
  await openReady(page, '/en/admin/timetables/routine-c11-a-1');
  const bare: string[] = [];
  for (let step = 0; step < 45; step += 1) {
    await page.keyboard.press('Tab');
    const lost = await page.evaluate(() => {
      const node = document.activeElement as HTMLElement | null;
      if (!node || node === document.body) return null;
      const seen = (item: Element) => {
        const { outlineStyle, outlineWidth, boxShadow } = getComputedStyle(item);
        return (outlineStyle !== 'none' && parseFloat(outlineWidth) > 0) || boxShadow !== 'none';
      };
      return seen(node)
        ? null
        : `${node.tagName} ${node.getAttribute('aria-label') ?? node.textContent}`;
    });
    if (lost) bare.push(lost);
  }
  expect(bare).toEqual([]);
});
