import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';

const ROUTE = '/tools/ai-dev-productivity/';
const SOURCE = 'src/builds/07-ai-dev-productivity.md';
const screenshotsDir = path.resolve('artifacts', 'playwright');
const agentArtifactsDir = '/opt/cursor/artifacts';

const OWN_WORDS =
  'High seat adoption and more lines of code can look like a win while review queues and rework quietly erase the time AI saved. I built a local tracker that compares a baseline period against an AI-assisted period and returns one verdict: scale, fix the bottleneck, or pause or cut. Instead of vanity adoption metrics, it decides from net realised hours, the monthly value left after review, rework, and license cost, and how quickly enablement pays back. Across 8 team profiles it returned the expected verdict 8 of 8 times in 185.8 ms at ₹0 API cost, telling healthy squads to scale, flagging code-flood review queues and slow payback to fix first, and cutting shelfware or hidden negative net hours. All 8 profiles are synthetic EXAMPLE data valued at an EXAMPLE $65/hr blended rate, proving the decision model cleanly without using any real employer data.';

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
    const root = document.querySelector('#prod-tracker') || document.querySelector('main') || document.body;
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

async function scrollThroughPage(page: import('@playwright/test').Page) {
  await page.evaluate(async () => {
    const step = Math.max(240, Math.floor(window.innerHeight * 0.7));
    const max = document.body.scrollHeight;
    for (let y = 0; y < max; y += step) {
      window.scrollTo({ top: y, behavior: 'instant' });
      await new Promise((r) => setTimeout(r, 40));
    }
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' });
  });
  await page.waitForTimeout(120);
}

async function scrollHeadingToTop(page: import('@playwright/test').Page, selector: string) {
  await page.locator(selector).evaluate((el) => {
    const top = el.getBoundingClientRect().top + window.scrollY - 84;
    window.scrollTo({ top: Math.max(0, top), behavior: 'instant' });
  });
  await page.waitForTimeout(80);
}

test.describe('AI Dev-Productivity Tracker Build 07', () => {
  test('page copy, results table, source counts, and layout guards', async ({ page }) => {
    const src = fs.readFileSync(SOURCE, 'utf8');
    expect(src.includes('\u2014'), 'em dash in source markdown').toBeFalsy();
    expect(src.includes('&mdash;'), 'mdash entity in source markdown').toBeFalsy();
    expect(src).toContain(OWN_WORDS);
    const mdCounts = countMarkdown(src);

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(ROUTE, { waitUntil: 'networkidle' });

    await expect(page.locator('.tracker-title')).toHaveText('AI Dev-Productivity & Realised-Benefit Tracker');
    await expect(page.locator('.kicker')).toHaveText('Build 07 · Useful AI');
    await expect(page.locator('.tag')).toHaveText('LOCAL TRACKER');
    await expect(page.locator('.sub')).toHaveText(
      'Seat adoption and lines of code do not prove an AI coding rollout paid off.',
    );
    await expect(page.locator('.build-body')).toContainText(OWN_WORDS);
    await expect(page.getByRole('heading', { name: 'In my own words' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Verdict rules (approved 27 Dec 2026)' })).toBeVisible();
    await expect(page.locator('.build-body')).toContainText('PAUSE_OR_CUT');
    await expect(page.locator('.build-body')).toContainText('SCALE');
    await expect(page.locator('.build-body')).toContainText('FIX_BOTTLENECK');
    await expect(page.locator('.example-banner')).toContainText(
      'EXAMPLE synthetic data ($65/hr EXAMPLE blended rate)',
    );
    await expect(page.locator('.build-body')).toContainText('Cycle time');
    await expect(page.locator('.build-body')).toContainText('Review wait');
    await expect(page.locator('.build-body')).toContainText('Rework rate');
    await expect(page.locator('.build-body')).toContainText('Escaped defects');
    await expect(page.locator('.build-body')).toContainText('Net realised hours');
    await expect(page.locator('.build-body')).toContainText('Net monthly value');
    await expect(page.locator('.build-body')).toContainText('Realised ROI');
    await expect(page.locator('.build-body')).toContainText('Payback');
    await expect(page.locator('.build-body')).toContainText('Vanity metrics');
    await expect(page.locator('.build-body')).toContainText('20261227-233307_productivity.json');
    await expect(page.locator('.build-body')).toContainText('8/8 scenarios PASS');
    await expect(page.locator('.build-body')).toContainText('185.8 ms');
    await expect(page.locator('.build-body')).toContainText('EXAMPLE');
    await expect(page.locator('.build-body')).toContainText('t01');
    await expect(page.locator('.build-body')).toContainText('t08');
    await expect(page.locator('.build-body')).toContainText('-25%');
    await expect(page.locator('.build-body')).toContainText('$3,250');
    await expect(page.locator('.build-body')).toContainText('-$3,150');
    await expect(page.locator('.build-body')).toContainText('-1.63x');
    await expect(page.locator('.build-body table')).toHaveCount(1);
    await expect(page.locator('.build-body tbody tr')).toHaveCount(8);

    const visibleText = await page.locator('#prod-tracker').innerText();
    expect(visibleText.includes('\u2014'), 'em dash in visible copy').toBeFalsy();
    expect(visibleText.toLowerCase().includes('evernorth')).toBeFalsy();
    expect(visibleText.toLowerCase().includes('cigna')).toBeFalsy();
    expect(visibleText.includes('EXAMPLE')).toBeTruthy();

    const html = await page.content();
    expect(html.includes('\u2014'), 'em dash in built HTML').toBeFalsy();
    expect(html.includes('&mdash;'), 'mdash entity in built HTML').toBeFalsy();

    const ownWordsText = await page.locator('.build-body p').first().innerText();
    expect(ownWordsText.replace(/\s+/g, ' ').trim()).toBe(OWN_WORDS);

    const domCounts = await page.evaluate(() => {
      const root = document.querySelector('.build-body');
      const wrap = document.querySelector('#prod-tracker');
      if (!root || !wrap) return null;
      const q = (sel: string) => root.querySelectorAll(sel).length;
      const links = Array.from(wrap.querySelectorAll('a[href]')).filter(
        (el) => !el.classList.contains('back-link'),
      ).length;
      return { h2: q('h2'), h3: q('h3'), li: q('li'), a: links, table: q('table') };
    });
    expect(domCounts).not.toBeNull();
    expect(domCounts!.h2, 'h2 count').toBe(mdCounts.h2);
    expect(domCounts!.h3, 'h3 count').toBe(mdCounts.h3);
    expect(domCounts!.li, 'li count').toBe(mdCounts.li);
    expect(domCounts!.a, 'a count').toBe(mdCounts.a);
    expect(domCounts!.table, 'table count').toBe(mdCounts.table);

    await scrollThroughPage(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await saveShot(page, 'build07_top_1280');
    await scrollHeadingToTop(page, '#results');
    await saveShot(page, 'build07_results_1280');
    await scrollHeadingToTop(page, '#glossary');
    await saveShot(page, 'build07_glossary_1280');
    await scrollHeadingToTop(page, '#limits');
    await saveShot(page, 'build07_limits_1280');
    await assertNoOverflow(page);
    await assertNoHiddenAfterScroll(page);

    const desktopTable = await page.evaluate(() => {
      const thead = document.querySelector('.eval-block thead') as HTMLElement | null;
      return thead ? getComputedStyle(thead).display !== 'none' : false;
    });
    expect(desktopTable, 'results table visible at 1280px').toBeTruthy();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(ROUTE, { waitUntil: 'networkidle' });
    await scrollThroughPage(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await saveShot(page, 'build07_top_390');
    await scrollHeadingToTop(page, '#results');
    await saveShot(page, 'build07_results_390');
    await scrollHeadingToTop(page, '#glossary');
    await saveShot(page, 'build07_glossary_390');
    await scrollHeadingToTop(page, '#limits');
    await saveShot(page, 'build07_limits_390');
    await assertNoOverflow(page);
    await assertNoHiddenAfterScroll(page);

    const stacked = await page.evaluate(() => {
      const thead = document.querySelector('.eval-block thead') as HTMLElement | null;
      return thead ? getComputedStyle(thead).display === 'none' : false;
    });
    expect(stacked, 'tables stack as cards at 390px').toBeTruthy();
  });

  test('tools index links to Build 07 and back navigation works', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/tools/', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Tools' })).toBeVisible();
    await expect(page.getByRole('link', { name: /AI Dev-Productivity & Realised-Benefit Tracker/i })).toBeVisible();
    await expect(page.locator('.tool-link[href="/tools/ai-dev-productivity/"] .tool-meta')).toHaveText(
      'Build 07 · Productivity · LOCAL TRACKER',
    );
    await expect(page.locator('.tool-link[href="/tools/ai-dev-productivity/"] .tool-copy')).toContainText(
      'A local tracker that compares a baseline period against an AI-assisted period and returns scale, fix the bottleneck, or pause or cut from net realised hours and payback.',
    );
    const toolsText = await page.locator('.tools').innerText();
    expect(toolsText.includes('\u2014'), 'em dash on tools index').toBeFalsy();
    expect(toolsText.includes('EXAMPLE') || toolsText.includes('AI Dev-Productivity')).toBeTruthy();
    await scrollThroughPage(page);
    await page.locator('a[href="/tools/ai-dev-productivity/"]').scrollIntoViewIfNeeded();
    await saveShot(page, 'tools_index_build07_1280');
    await page.getByRole('link', { name: /AI Dev-Productivity & Realised-Benefit Tracker/i }).click();
    await expect(page).toHaveURL(/\/tools\/ai-dev-productivity\/?/);
    await page.getByRole('link', { name: /Tools/i }).first().click();
    await expect(page).toHaveURL(/\/tools\/?$/);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/tools/', { waitUntil: 'networkidle' });
    const toolsTextMobile = await page.locator('.tools').innerText();
    expect(toolsTextMobile.includes('\u2014'), 'em dash on tools index').toBeFalsy();
    expect(toolsTextMobile.includes('&mdash;'), 'mdash entity on tools index').toBeFalsy();
    await scrollThroughPage(page);
    await page.locator('a[href="/tools/ai-dev-productivity/"]').scrollIntoViewIfNeeded();
    await saveShot(page, 'tools_index_build07_390');
    await assertNoOverflow(page);
    await page.getByRole('link', { name: /AI Dev-Productivity & Realised-Benefit Tracker/i }).click();
    await expect(page).toHaveURL(/\/tools\/ai-dev-productivity\/?/);
    await page.locator('.back-link').click();
    await expect(page).toHaveURL(/\/tools\/?$/);
  });
});
