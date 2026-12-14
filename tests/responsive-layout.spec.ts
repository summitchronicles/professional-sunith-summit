import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';

type Counts = { h2: number; h3: number; li: number; a: number };

const VIEWPORTS = [390, 768, 1280, 1440, 1920] as const;

const MAIN_ROUTES = [
  '/',
  '/thinking/',
  '/tools/',
  '/tools/ai-roi-calculator/',
  '/thinking/gcc-decision-rights/',
];

function allContentFilesUnder(dir: string): string[] {
  const out: string[] = [];
  function walk(p: string) {
    for (const e of fs.readdirSync(p, { withFileTypes: true })) {
      const fp = path.join(p, e.name);
      if (e.isDirectory()) walk(fp);
      else if (/\.(md|mdx)$/.test(e.name)) out.push(fp);
    }
  }
  if (fs.existsSync(dir)) walk(dir);
  return out;
}

function routeFromContentPath(p: string): string {
  const match = p.match(/^src\/content\/([^/]+)\/(.+?)\.(md|mdx)$/);
  if (!match) throw new Error(`Cannot map route from ${p}`);
  return `/${match[1]}/${match[2]}/`;
}

function readSource(p: string): string {
  const raw = fs.readFileSync(p, 'utf8');
  return raw.replace(/^---[\s\S]*?---\s*/, '');
}

function countMarkdown(source: string): Counts {
  const lexer = new marked.Lexer({ gfm: true });
  const tokens = lexer.lex(source);
  let h2 = 0,
    h3 = 0,
    li = 0,
    a = 0;
  function walk(toks: any[]) {
    for (const t of toks) {
      if (t.type === 'heading') {
        if (t.depth === 2) h2++;
        if (t.depth === 3) h3++;
        if (t.tokens) walk(t.tokens);
      } else if (t.type === 'list') {
        for (const it of t.items) {
          li++;
          if (it.tokens) walk(it.tokens);
        }
      } else if (t.type === 'link') {
        a++;
        if (t.tokens) walk(t.tokens);
      } else if (t.tokens) {
        walk(t.tokens);
      }
    }
  }
  walk(tokens as any);
  return { h2, h3, li, a };
}

async function countDom(page: import('@playwright/test').Page, selectorRoot: string): Promise<Counts> {
  return await page.evaluate((rootSel) => {
    const root = document.querySelector(rootSel) || document;
    const q = (sel: string) => root.querySelectorAll(sel).length;
    return { h2: q('h2'), h3: q('h3'), li: q('li'), a: q('a[href]') };
  }, selectorRoot);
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

test.describe('responsive layout', () => {
  for (const route of MAIN_ROUTES) {
    test(`${route} has no overflow or hidden content across viewports`, async ({ page }) => {
      for (const width of VIEWPORTS) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(route, { waitUntil: 'networkidle' });
        const label = `${route} @${width}`;
        await assertNoOverflow(page, label);
        await assertNoHiddenAfterScroll(page, label);
      }
    });
  }

  test('essay pages preserve heading, list, and link counts from source', async ({ page }) => {
    const files = [
      ...allContentFilesUnder('src/content/thinking'),
      ...allContentFilesUnder('src/content/work'),
    ].filter((file) => {
      const raw = fs.readFileSync(file, 'utf8');
      const fm = raw.match(/^---[\s\S]*?---/);
      return !(fm && /(?:^|\n)draft:\s*true(?:\s|$)/m.test(fm[0]));
    });
    expect(files.length, 'expected published essay/content files').toBeGreaterThan(0);

    await page.setViewportSize({ width: 1440, height: 900 });

    for (const file of files) {
      const route = routeFromContentPath(file);
      const mdCounts = countMarkdown(readSource(file));
      await page.goto(route, { waitUntil: 'networkidle' });
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(80);

      const domCounts = await countDom(page, '.essay-body, .work-body, .prose');
      expect(domCounts.h2, `h2 count for ${route}`).toBe(mdCounts.h2);
      expect(domCounts.h3, `h3 count for ${route}`).toBe(mdCounts.h3);
      expect(domCounts.li, `li count for ${route}`).toBe(mdCounts.li);
      expect(domCounts.a, `a count for ${route}`).toBe(mdCounts.a);
    }
  });

  test('desktop containers use wider max-width than tablet measure', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });

    const widths = await page.evaluate(() => {
      const section = document.querySelector('.section') as HTMLElement | null;
      const measure = getComputedStyle(document.documentElement).getPropertyValue('--measure').trim();
      const content = getComputedStyle(document.documentElement).getPropertyValue('--content-width').trim();
      return {
        sectionWidth: section ? section.getBoundingClientRect().width : 0,
        measure,
        content,
        viewport: window.innerWidth,
      };
    });

    expect(widths.sectionWidth, 'homepage section should use most of 1440px').toBeGreaterThan(1200);
    expect(widths.content.trim()).toBe('84rem');
  });

  test('calculator step 1 uses multi-column scenario cards on desktop', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/tools/ai-roi-calculator/', { waitUntil: 'networkidle' });

    const layout = await page.evaluate(() => {
      const scn = document.querySelector('.roi-calc .scn') as HTMLElement | null;
      const cards = Array.from(document.querySelectorAll('.roi-calc .scard')) as HTMLElement[];
      if (!scn || cards.length < 2) return null;
      const tops = cards.map((c) => Math.round(c.getBoundingClientRect().top));
      const wrap = document.querySelector('.roi-calc .wrap') as HTMLElement | null;
      return {
        sameRow: tops[0] === tops[1],
        wrapWidth: wrap ? wrap.getBoundingClientRect().width : 0,
        columns: getComputedStyle(scn).gridTemplateColumns.split(' ').length,
      };
    });

    expect(layout, 'scenario cards missing').not.toBeNull();
    expect(layout!.sameRow, 'first two scenario cards should sit side by side').toBeTruthy();
    expect(layout!.columns).toBeGreaterThanOrEqual(2);
    expect(layout!.wrapWidth).toBeGreaterThan(1000);
  });

  test('calculator step 3 keeps compare figures close inside a shared column', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 900 });
    await page.goto('/tools/ai-roi-calculator/', { waitUntil: 'networkidle' });
    await page.locator('#to2').click();
    await page.locator('#to3').click();

    const layout = await page.evaluate(() => {
      const panel = document.querySelector('#p3') as HTMLElement | null;
      const cols = Array.from(document.querySelectorAll('#p3 .hcol')) as HTMLElement[];
      const bars = document.querySelector('#p3 .bars') as HTMLElement | null;
      const drawerBtn = document.querySelector('#p3 .drawerbtn') as HTMLElement | null;
      if (!panel || cols.length < 2 || !bars || !drawerBtn) return null;
      const left = cols[0].getBoundingClientRect();
      const right = cols[1].getBoundingClientRect();
      const panelBox = panel.getBoundingClientRect();
      const barsBox = bars.getBoundingClientRect();
      const drawerBox = drawerBtn.getBoundingClientRect();
      return {
        panelWidth: panelBox.width,
        gapBetweenFigures: Math.round(right.left - left.right),
        barsAlignsLeft: Math.abs(barsBox.left - panelBox.left) < 2,
        drawerAlignsLeft: Math.abs(drawerBox.left - panelBox.left) < 2,
        drawerAlignsRight: Math.abs(drawerBox.right - panelBox.right) < 2,
      };
    });

    expect(layout, 'step 3 layout missing').not.toBeNull();
    expect(layout!.panelWidth, 'step 3 panel should stay around 60-64rem').toBeLessThanOrEqual(64 * 16 + 8);
    expect(layout!.panelWidth).toBeGreaterThan(40 * 16);
    expect(layout!.gapBetweenFigures, 'figures should sit close together').toBeLessThan(80);
    expect(layout!.barsAlignsLeft).toBeTruthy();
    expect(layout!.drawerAlignsLeft).toBeTruthy();
    expect(layout!.drawerAlignsRight).toBeTruthy();
  });

  test('essay full lines average 75 characters or fewer at 1920', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 900 });
    await page.goto('/thinking/gcc-decision-rights/', { waitUntil: 'networkidle' });
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(80);

    const stats = await page.evaluate(() => {
      const root = document.querySelector('.essay-body') || document.querySelector('.prose');
      if (!root) return { avg: 999, samples: 0, measure: '' };
      const paras = Array.from(root.querySelectorAll('p')) as HTMLElement[];
      const lengths: number[] = [];
      for (const p of paras) {
        const text = (p.innerText || '').replace(/\s+/g, ' ').trim();
        if (text.length < 80) continue;
        const width = p.getBoundingClientRect().width;
        if (width < 40) continue;
        const probe = document.createElement('span');
        probe.style.cssText =
          'position:absolute;visibility:hidden;white-space:nowrap;font:inherit;letter-spacing:inherit;';
        probe.textContent = 'abcdefghijklmnopqrstuvwxyz0123456789';
        p.appendChild(probe);
        const charWidth = probe.getBoundingClientRect().width / 36;
        probe.remove();
        if (!charWidth) continue;
        const charsPerLine = width / charWidth;
        lengths.push(charsPerLine);
      }
      const avg = lengths.length
        ? lengths.reduce((a, b) => a + b, 0) / lengths.length
        : 999;
      return {
        avg,
        samples: lengths.length,
        measure: getComputedStyle(document.documentElement).getPropertyValue('--measure').trim(),
      };
    });

    expect(stats.measure).toBe('62ch');
    expect(stats.samples, 'expected several full essay paragraphs').toBeGreaterThan(2);
    expect(stats.avg, `avg full-line chars was ${stats.avg}`).toBeLessThanOrEqual(75);
  });

  test('essay reading column is centred in the wide shell at 1920', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 900 });
    await page.goto('/thinking/gcc-decision-rights/', { waitUntil: 'networkidle' });

    const box = await page.evaluate(() => {
      const shell = document.querySelector('.essay') as HTMLElement | null;
      const body = document.querySelector('.essay-body') as HTMLElement | null;
      if (!shell || !body) return null;
      const s = shell.getBoundingClientRect();
      const b = body.getBoundingClientRect();
      return {
        shellCenter: (s.left + s.right) / 2,
        bodyCenter: (b.left + b.right) / 2,
        bodyWidth: b.width,
      };
    });

    expect(box).not.toBeNull();
    expect(Math.abs(box!.shellCenter - box!.bodyCenter), 'essay body should be centred in shell').toBeLessThan(4);
    expect(box!.bodyWidth).toBeLessThan(720);
  });
});
