import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';

const ROUTE = '/tools/ai-retry-simulator/';
const SOURCE = 'src/builds/09-ai-retry-simulator.md';
const screenshotsDir = path.resolve('artifacts', 'playwright');
const agentArtifactsDir = '/opt/cursor/artifacts';

const OWN_WORDS =
  "I built a small simulator to see how apps sharing one AI key recover after a 10-second outage (EXAMPLE numbers). Best case: 800 failed calls ÷ 20 spare calls a second = 40 seconds. When every app retries on the same 2-second timer, recovery takes 122 seconds. Random wait times spread the calls out, so the shared capacity doesn't get eaten up, and recovery drops to 54 seconds. My rule: spread retries out, cap the attempts, and serve live customers first.";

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
    const root = document.querySelector('#retry-sim') || document.querySelector('main') || document.body;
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

test.describe('AI Cost-and-Retry Simulator Build 09', () => {
  test('page copy, results table, source counts, and layout guards', async ({ page }) => {
    const src = fs.readFileSync(SOURCE, 'utf8');
    expect(src.includes('\u2014'), 'em dash in source markdown').toBeFalsy();
    expect(src.includes('&mdash;'), 'mdash entity in source markdown').toBeFalsy();
    expect(src).toContain(OWN_WORDS);
    const mdCounts = countMarkdown(src);

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(ROUTE, { waitUntil: 'networkidle' });

    await expect(page.locator('.sim-title')).toHaveText('AI Cost-and-Retry Simulator');
    await expect(page.locator('.kicker')).toHaveText('Build 09 · Reliable systems');
    await expect(page.locator('.tag')).toHaveText('LOCAL SIMULATOR');
    await expect(page.locator('.sub')).toHaveText(
      'A short outage on a shared AI key can last much longer if every app retries at the same moment.',
    );
    await expect(page.locator('.status')).toContainText('EXAMPLE');
    await expect(page.locator('.status')).toContainText(
      'every 20 rejected (HTTP 429) attempts in one second remove 1 capacity slot from the next second only',
    );
    await expect(page.locator('.build-body')).toContainText(OWN_WORDS);
    await expect(page.getByRole('heading', { name: 'In my own words' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Default EXAMPLE setup' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Scenarios (approved 2 Jan 2027)' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'How a call moves through the simulator' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Official verified final run (2 Jan 2027, EXAMPLE)' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Plain-English glossary' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Key assumptions' })).toBeVisible();
    await expect(page.locator('.build-body')).toContainText('Rate limit');
    await expect(page.locator('.build-body')).toContainText('HTTP 429');
    await expect(page.locator('.build-body')).toContainText('Retry');
    await expect(page.locator('.build-body')).toContainText('Exponential backoff');
    await expect(page.locator('.build-body')).toContainText('Jitter');
    await expect(page.locator('.build-body')).toContainText('Retry cap');
    await expect(page.locator('.build-body')).toContainText('Backlog');
    await expect(page.locator('.build-body')).toContainText('Live vs batch priority');
    await expect(page.locator('.build-body')).toContainText('20270102-193038_simulator_official.json');
    await expect(page.locator('.build-body')).toContainText('5/5 scenarios PASS');
    await expect(page.locator('.build-body')).toContainText('76.7 ms');
    await expect(page.locator('.build-body')).toContainText('EXAMPLE');
    await expect(page.locator('.build-body')).toContainText('s01');
    await expect(page.locator('.build-body')).toContainText('s05');
    await expect(page.locator('.build-body')).toContainText('₹17,480.50');
    await expect(page.locator('.build-body')).toContainText('477');
    await expect(page.locator('.build-body')).toContainText(
      's04 recovers fastest only because it drops 477 calls',
    );
    await expect(page.locator('.build-body table')).toHaveCount(2);
    await expect(page.locator('.build-body .results-table tbody tr')).toHaveCount(5);
    await expect(page.locator('.pipeline li')).toHaveCount(7);
    await expect(page.locator('pre, code.language-mermaid')).toHaveCount(0);

    const visibleText = await page.locator('#retry-sim').innerText();
    expect(visibleText.includes('\u2014'), 'em dash in visible copy').toBeFalsy();
    expect(visibleText.toLowerCase().includes('evernorth')).toBeFalsy();
    expect(visibleText.toLowerCase().includes('cigna')).toBeFalsy();
    expect(visibleText.includes('EXAMPLE')).toBeTruthy();

    const html = await page.content();
    expect(html.includes('\u2014'), 'em dash in built HTML').toBeFalsy();
    expect(html.includes('&mdash;'), 'mdash entity in built HTML').toBeFalsy();

    const build05 = page.locator('#retry-sim a[href="/tools/dpdp-resilient-pipeline/"]');
    await expect(build05).toHaveCount(2);

    const ownWordsText = await page.locator('.build-body p').first().innerText();
    expect(ownWordsText.replace(/\s+/g, ' ').trim()).toBe(OWN_WORDS);

    const domCounts = await page.evaluate(() => {
      const root = document.querySelector('.build-body');
      const wrap = document.querySelector('#retry-sim');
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
    await saveShot(page, 'build09_top_1280');
    await scrollHeadingToTop(page, '#results');
    await saveShot(page, 'build09_results_1280');
    await scrollHeadingToTop(page, '#glossary');
    await saveShot(page, 'build09_glossary_1280');
    await scrollHeadingToTop(page, '#limits');
    await saveShot(page, 'build09_limits_1280');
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
    await saveShot(page, 'build09_top_390');
    await scrollHeadingToTop(page, '#results');
    await saveShot(page, 'build09_results_390');
    await scrollHeadingToTop(page, '#glossary');
    await saveShot(page, 'build09_glossary_390');
    await scrollHeadingToTop(page, '#limits');
    await saveShot(page, 'build09_limits_390');
    await assertNoOverflow(page);
    await assertNoHiddenAfterScroll(page);

    const stacked = await page.evaluate(() => {
      const thead = document.querySelector('.eval-block thead') as HTMLElement | null;
      return thead ? getComputedStyle(thead).display === 'none' : false;
    });
    expect(stacked, 'tables stack as cards at 390px').toBeTruthy();
  });

  test('tools index links to Build 09 and back navigation works', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/tools/', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Tools' })).toBeVisible();
    await expect(page.getByRole('link', { name: /AI Cost-and-Retry Simulator/i })).toBeVisible();
    await expect(page.locator('.tool-link[href="/tools/ai-retry-simulator/"] .tool-meta')).toHaveText(
      'Build 09 · Simulator · LOCAL SIMULATOR',
    );
    await expect(page.locator('.tool-link[href="/tools/ai-retry-simulator/"] .tool-copy')).toContainText(
      'A local simulator that shows how a short AI provider outage on a shared key turns into a longer outage, and what retries cost in EXAMPLE rupees.',
    );
    const toolsText = await page.locator('.tools').innerText();
    expect(toolsText.includes('\u2014'), 'em dash on tools index').toBeFalsy();
    expect(toolsText.includes('EXAMPLE') || toolsText.includes('AI Cost-and-Retry')).toBeTruthy();
    await scrollThroughPage(page);
    await page.locator('a[href="/tools/ai-retry-simulator/"]').scrollIntoViewIfNeeded();
    await saveShot(page, 'tools_index_build09_1280');
    await page.getByRole('link', { name: /AI Cost-and-Retry Simulator/i }).click();
    await expect(page).toHaveURL(/\/tools\/ai-retry-simulator\/?/);
    await page.getByRole('link', { name: /Tools/i }).first().click();
    await expect(page).toHaveURL(/\/tools\/?$/);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/tools/', { waitUntil: 'networkidle' });
    const toolsTextMobile = await page.locator('.tools').innerText();
    expect(toolsTextMobile.includes('\u2014'), 'em dash on tools index').toBeFalsy();
    expect(toolsTextMobile.includes('&mdash;'), 'mdash entity on tools index').toBeFalsy();
    await scrollThroughPage(page);
    await page.locator('a[href="/tools/ai-retry-simulator/"]').scrollIntoViewIfNeeded();
    await saveShot(page, 'tools_index_build09_390');
    await assertNoOverflow(page);
    await page.getByRole('link', { name: /AI Cost-and-Retry Simulator/i }).click();
    await expect(page).toHaveURL(/\/tools\/ai-retry-simulator\/?/);
    await page.locator('.back-link').click();
    await expect(page).toHaveURL(/\/tools\/?$/);
  });
});
