import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const counts = JSON.parse(
  fs.readFileSync(path.resolve('tests/content-counts.json'), 'utf8')
) as Record<string, { h1: number; h2: number; h3: number; li: number; a: number }>;

const WIDTHS = [
  360, 390, 430, 600, 768, 834, 900, 1000, 1024, 1100, 1180, 1280, 1366, 1440, 1536,
  1680, 1920, 2560,
] as const;

const PAGE_TYPES = [
  '/',
  '/thinking/',
  '/thinking/gcc-decision-rights/',
  '/thinking/what-running-a-gcc-takes/',
  '/thinking/what-engineering-leadership-must-become-in-an-ai-first-organization/',
  '/tools/',
  '/tools/ai-roi-calculator/',
  '/tools/dpdp-act-qa/',
  '/tools/dpdp-act-qa/postmortem-001/',
  '/tools/dpdp-eval-harness/',
  '/tools/dpdp-guarded-agent/',
  '/tools/dpdp-resilient-pipeline/',
  '/tools/ai-governance-gate/',
  '/tools/ai-dev-productivity/',
  '/tools/ai-retry-simulator/',
  '/work/summit-chronicles/',
  '/gdc-to-gic-checklist/',
  '/404.html',
];

type Box = { left: number; right: number; top: number; bottom: number; width: number; height: number };

function almostEqual(a: number, b: number, tol = 2) {
  return Math.abs(a - b) <= tol;
}

async function assertNoOverflow(page: import('@playwright/test').Page, label: string) {
  const overflowOK = await page.evaluate(() => {
    const doc = document.documentElement;
    return doc.scrollWidth <= window.innerWidth + 1;
  });
  expect(overflowOK, `horizontal overflow ${label}`).toBeTruthy();
}

async function assertNoHiddenAfterScroll(page: import('@playwright/test').Page, label: string) {
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(120);
  const hiddenCount = await page.evaluate(() => {
    const root = document.querySelector('main') || document.body;
    const nodes = root.querySelectorAll<HTMLElement>('*');
    let hidden = 0;
    nodes.forEach((el) => {
      if (el.hasAttribute('hidden') || el.closest('[hidden]')) return;
      const cs = window.getComputedStyle(el);
      if (cs.display === 'none') return;
      if (cs.opacity === '0' || cs.visibility === 'hidden') hidden++;
    });
    return hidden;
  });
  expect(hiddenCount, `hidden elements after scroll ${label}`).toBe(0);
}

test.describe('layout at every listed viewport', () => {
  for (const route of PAGE_TYPES) {
    test(`${route} stays aligned and usable at every listed width`, async ({ page }) => {
      test.setTimeout(180_000);

      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(route, { waitUntil: 'networkidle' });
        const label = `${route} @${width}`;

        await assertNoOverflow(page, label);
        await assertNoHiddenAfterScroll(page, label);

        if (width >= 768) {
          const layout = await page.evaluate(() => {
            const rect = (el: Element | null): Box | null => {
              if (!el) return null;
              const r = el.getBoundingClientRect();
              return {
                left: r.left,
                right: r.right,
                top: r.top,
                bottom: r.bottom,
                width: r.width,
                height: r.height,
              };
            };
            const header = rect(document.querySelector('.header .nav') || document.querySelector('.masthead'));
            const containers = [
              document.querySelector('.hero-copy'),
              document.querySelector('.section'),
              document.querySelector('.tools'),
              document.querySelector('.essay'),
              document.querySelector('.work-story'),
              document.querySelector('.wrap'),
              document.querySelector('.not-found'),
              document.querySelector('.expedition'),
            ]
              .map(rect)
              .filter(Boolean) as Box[];
            const reading = rect(
              document.querySelector('.essay-reading') || document.querySelector('.work-reading')
            );
            return { header, containers, reading, viewport: window.innerWidth };
          });

          expect(layout.header, `missing header/nav ${label}`).not.toBeNull();
          expect(layout.containers.length, `missing main container ${label}`).toBeGreaterThan(0);

          for (const container of layout.containers) {
            const aligned =
              almostEqual(container.left, layout.header!.left) &&
              almostEqual(container.right, layout.header!.right);
            const centred = almostEqual(
              container.left,
              layout.viewport - container.right
            );
            expect(
              aligned || centred,
              `container edges ${container.left.toFixed(1)}-${container.right.toFixed(1)} vs header ${layout.header!.left.toFixed(1)}-${layout.header!.right.toFixed(1)} ${label}`
            ).toBeTruthy();
          }

          if (layout.reading) {
            const readingCentred = almostEqual(
              layout.reading.left,
              layout.viewport - layout.reading.right
            );
            const readingAligned =
              almostEqual(layout.reading.left, layout.header!.left) &&
              almostEqual(layout.reading.right, layout.header!.right);
            expect(
              readingCentred || readingAligned,
              `reading column not centred or aligned ${label}`
            ).toBeTruthy();
          }
        }

        if (route === '/') {
          const headings = await page.evaluate(() => {
            const blocks = ['.focus-intro', '.work-heading']
              .map((sel) => document.querySelector(sel) as HTMLElement | null)
              .filter(Boolean) as HTMLElement[];
            return blocks.map((block) => {
              const heading = block.querySelector('h2');
              const cols = getComputedStyle(block).gridTemplateColumns.split(' ').filter(Boolean);
              const b = block.getBoundingClientRect();
              const h = heading ? heading.getBoundingClientRect() : null;
              return {
                twoCol: cols.length >= 2,
                headingTop: h ? h.top : 0,
                mid: b.top + b.height / 2,
                headingBottom: h ? h.bottom : 0,
              };
            });
          });

          for (const item of headings) {
            if (!item.twoCol) continue;
            expect(
              item.headingTop < item.mid,
              `two-column heading sits below the bottom half of its section on ${label}`
            ).toBeTruthy();
          }
        }
      }
    });
  }

  test('heading, list, and link counts match main for every page', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    for (const [route, expected] of Object.entries(counts)) {
      await page.goto(route, { waitUntil: 'networkidle' });
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(80);
      const actual = await page.evaluate(() => ({
        h1: document.querySelectorAll('h1').length,
        h2: document.querySelectorAll('h2').length,
        h3: document.querySelectorAll('h3').length,
        li: document.querySelectorAll('li').length,
        a: document.querySelectorAll('a[href]').length,
      }));
      expect(actual, `content counts changed on ${route}`).toEqual(expected);
    }
  });

  test('analytics and search console tags stay intact', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const html = await page.content();
    expect(html).toContain('G-TDZVKNLCY2');
    expect(html).toContain('google-site-verification');
    expect(html).toContain('LQ726fCfxMGWopTjhbyV22F6YbUck2kChZ3RPWklvFY');
    expect(html).toContain('Engineering and Strategy Leader');
  });
});
