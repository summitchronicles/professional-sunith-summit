import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';

const ROUTE = '/tools/dpdp-eval-harness/';
const SOURCE = 'src/builds/03-dpdp-eval-harness.md';
const screenshotsDir = path.resolve('artifacts', 'playwright');
const agentArtifactsDir = '/opt/cursor/artifacts';

const OWN_WORDS =
  'A high score on familiar questions says little about how a system holds up in the wild. After Build 02 hit 20/20 in the first 5 results on my original DPDP questions, I built a local eval harness (₹0 API cost) to test what breaks: whether the right legal section lands #1 or in the first 5, how high it ranks (more credit for #2 than #5), how wide the uncertainty range is on small test sets, and whether every citation matches the source text word for word. On 10 new questions covering unseen sections, hybrid search put the right section #1 on only 3 of 10 (down from 15 of 20). On 10 everyday rewordings of the original questions, it found the right section in the first 5 on 7 of 10 (down from 10 of 10). That is why I measure before swapping models: any upgrade has to survive unseen questions and everyday wording, not just the test set it grew up on.';

type Counts = { h2: number; h3: number; li: number; a: number; table: number };

function ensureDirs() {
  fs.mkdirSync(screenshotsDir, { recursive: true });
  fs.mkdirSync(agentArtifactsDir, { recursive: true });
}

async function saveShot(page: import('@playwright/test').Page, name: string) {
  ensureDirs();
  const file = `${name}.png`;
  const buf = await page.screenshot({ fullPage: false });
  fs.writeFileSync(path.join(screenshotsDir, file), buf);
  fs.writeFileSync(path.join(agentArtifactsDir, file), buf);
}

function countMarkdown(source: string): Counts {
  const lexer = new marked.Lexer({ gfm: true });
  const tokens = lexer.lex(source);
  let h2 = 0,
    h3 = 0,
    li = 0,
    a = 0,
    table = 0;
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
      } else if (t.type === 'table') {
        table++;
      } else if (t.tokens) {
        walk(t.tokens);
      }
    }
  }
  walk(tokens as any);
  return { h2, h3, li, a, table };
}

async function assertNoOverflow(page: import('@playwright/test').Page) {
  const overflowOK = await page.evaluate(() => {
    const doc = document.documentElement;
    return doc.scrollWidth <= doc.clientWidth;
  });
  expect(overflowOK, 'horizontal overflow').toBeTruthy();
}

async function assertNoHiddenAfterScroll(page: import('@playwright/test').Page) {
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(120);
  const hiddenCount = await page.evaluate(() => {
    const root = document.querySelector('#dpdp-eval') || document.querySelector('main') || document.body;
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
  expect(hiddenCount, 'hidden elements after scroll').toBe(0);

  const unrevealed = await page.locator('.reveal:not(.visible)').count();
  expect(unrevealed, 'unrevealed .reveal nodes').toBe(0);
}

test.describe('DPDP Eval Harness Build 03', () => {
  test('page copy, eval tables, source counts, and layout guards', async ({ page }) => {
    const src = fs.readFileSync(SOURCE, 'utf8');
    expect(src.includes('\u2014'), 'em dash in source markdown').toBeFalsy();
    expect(src.includes('&mdash;'), 'mdash entity in source markdown').toBeFalsy();
    expect(src).toContain(OWN_WORDS);
    const mdCounts = countMarkdown(src);

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(ROUTE, { waitUntil: 'networkidle' });

    await expect(page.locator('.eval-title')).toHaveText('DPDP Eval Harness');
    await expect(page.locator('.kicker')).toHaveText('Build 03 · Useful AI');
    await expect(page.locator('.tag')).toHaveText('RETRIEVAL ONLY');
    await expect(page.locator('.build-body')).toContainText(OWN_WORDS);
    await expect(page.getByRole('heading', { name: 'In my own words' })).toBeVisible();
    await expect(page.locator('.build-body')).toContainText('#1 result (Hit@1)');
    await expect(page.locator('.build-body')).toContainText('First 3 (Hit@3)');
    await expect(page.locator('.build-body')).toContainText('First 5 (Hit@5)');
    await expect(page.locator('.build-body')).toContainText('Rank score (MRR@5, Mean Reciprocal Rank, top 5)');
    await expect(page.locator('.build-body')).toContainText('Wilson 95% confidence interval');
    await expect(page.locator('.build-body')).toContainText('Citation check (grounding)');
    await expect(page.locator('.eval-block table').first()).toContainText('15/20 (75%, Wilson 95% 53%-89%)');
    await expect(page.locator('.eval-block table').first()).toContainText('0.850');
    await expect(page.locator('.build-body')).toContainText('3/10 (30%, Wilson 95% 11%-60%)');
    await expect(page.locator('.build-body')).toContainText('7/10 (70%, Wilson 95% 40%-89%)');
    await expect(page.locator('.build-body')).toContainText('0.533');
    await expect(page.locator('.build-body')).toContainText('h02');
    await expect(page.locator('.build-body')).toContainText('p10');
    await expect(page.locator('.build-body table')).toHaveCount(4);

    const visibleText = await page.locator('#dpdp-eval').innerText();
    expect(visibleText.includes('\u2014'), 'em dash in visible copy').toBeFalsy();
    expect(visibleText.toLowerCase().includes('evernorth')).toBeFalsy();
    expect(visibleText.toLowerCase().includes('cigna')).toBeFalsy();

    const html = await page.content();
    expect(html.includes('\u2014'), 'em dash in built HTML').toBeFalsy();
    expect(html.includes('&mdash;'), 'mdash entity in built HTML').toBeFalsy();

    const build02 = page.locator('.build-body a[href="/tools/dpdp-act-qa/"]');
    await expect(build02).toHaveCount(1);

    const domCounts = await page.evaluate(() => {
      const root = document.querySelector('.build-body');
      if (!root) return null;
      const q = (sel: string) => root.querySelectorAll(sel).length;
      return { h2: q('h2'), h3: q('h3'), li: q('li'), a: q('a[href]'), table: q('table') };
    });
    expect(domCounts).not.toBeNull();
    expect(domCounts!.h2, 'h2 count').toBe(mdCounts.h2);
    expect(domCounts!.h3, 'h3 count').toBe(mdCounts.h3);
    expect(domCounts!.li, 'li count').toBe(mdCounts.li);
    expect(domCounts!.a, 'a count').toBe(mdCounts.a);
    expect(domCounts!.table, 'table count').toBe(mdCounts.table);

    await saveShot(page, 'dpdp-eval-harness-1280');
    await assertNoOverflow(page);
    await assertNoHiddenAfterScroll(page);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(ROUTE, { waitUntil: 'networkidle' });
    await saveShot(page, 'dpdp-eval-harness-390');
    await assertNoOverflow(page);
    await assertNoHiddenAfterScroll(page);
  });

  test('tools index links to Build 03 and back navigation works', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/tools/', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Tools' })).toBeVisible();
    await expect(page.getByRole('link', { name: /DPDP Eval Harness/i })).toBeVisible();
    await page.getByRole('link', { name: /DPDP Eval Harness/i }).click();
    await expect(page).toHaveURL(/\/tools\/dpdp-eval-harness\/?/);
    await page.getByRole('link', { name: /Tools/i }).first().click();
    await expect(page).toHaveURL(/\/tools\/?$/);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/tools/', { waitUntil: 'networkidle' });
    const toolsText = await page.locator('.tools').innerText();
    expect(toolsText.includes('\u2014'), 'em dash on tools index').toBeFalsy();
    await page.getByRole('link', { name: /DPDP Eval Harness/i }).click();
    await expect(page).toHaveURL(/\/tools\/dpdp-eval-harness\/?/);
    await page.locator('.back-link').click();
    await expect(page).toHaveURL(/\/tools\/?$/);
  });
});
