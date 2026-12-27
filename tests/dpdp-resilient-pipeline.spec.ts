import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';

const ROUTE = '/tools/dpdp-resilient-pipeline/';
const SOURCE = 'src/builds/05-dpdp-resilient-pipeline.md';
const screenshotsDir = path.resolve('artifacts', 'playwright');
const agentArtifactsDir = '/opt/cursor/artifacts';

const OWN_WORDS =
  'A system survives pressure when reliability lives in stored state and database rules, not in hoping nothing crashes. I built a local DPDP compliance pipeline and broke it on purpose across 10 approved failure scenarios, passing 10 of 10 in 175 ms at ₹0 API cost. After a crash, it resumed from the last checkpoint without redoing finished work, and idempotency keys plus a transactional outbox kept every request to one ticket and one delivery even when the crash hit between saving and marking the step done. Backoff with jitter spread 10 retries across 0.824 seconds instead of one synchronized wave, live breach triage jumped ahead of batch audits without starving them, a stale version check blocked a silent overwrite, and a poison pill moved to the dead-letter queue after 3 attempts while healthy jobs finished. Everything runs locally on SQLite with simulated crashes and a simulated clock, proving the state-machine rules on one machine before scaling out.';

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
    const root = document.querySelector('#dpdp-pipeline') || document.querySelector('main') || document.body;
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

test.describe('Resilient DPDP Request Pipeline Build 05', () => {
  test('page copy, results table, source counts, and layout guards', async ({ page }) => {
    const src = fs.readFileSync(SOURCE, 'utf8');
    expect(src.includes('\u2014'), 'em dash in source markdown').toBeFalsy();
    expect(src.includes('&mdash;'), 'mdash entity in source markdown').toBeFalsy();
    expect(src).toContain(OWN_WORDS);
    const mdCounts = countMarkdown(src);

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(ROUTE, { waitUntil: 'networkidle' });

    await expect(page.locator('.pipeline-title')).toHaveText('Resilient DPDP Request Pipeline');
    await expect(page.locator('.kicker')).toHaveText('Build 05 · Reliable systems');
    await expect(page.locator('.tag')).toHaveText('LOCAL SQLITE');
    await expect(page.locator('.sub')).toHaveText(
      'A pipeline that survives pressure keeps reliability in stored state and database rules, not in hoping nothing crashes.',
    );
    await expect(page.locator('.build-body')).toContainText(OWN_WORDS);
    await expect(page.getByRole('heading', { name: 'In my own words' })).toBeVisible();
    await expect(page.locator('.build-body')).toContainText('Checkpointing');
    await expect(page.locator('.build-body')).toContainText('Idempotency key');
    await expect(page.locator('.build-body')).toContainText('Transactional outbox');
    await expect(page.locator('.build-body')).toContainText('Exponential backoff with jitter');
    await expect(page.locator('.build-body')).toContainText('Live-over-batch priority and starvation guard');
    await expect(page.locator('.build-body')).toContainText('Optimistic concurrency (compare-and-set)');
    await expect(page.locator('.build-body')).toContainText('Dead-letter queue (DLQ)');
    await expect(page.locator('.build-body')).toContainText('Seeded fault injection');
    await expect(page.locator('.build-body')).toContainText('Simulated crash');
    await expect(page.locator('.build-body')).toContainText('20261227-230322_resilience.json');
    await expect(page.locator('.build-body')).toContainText('10/10 PASS');
    await expect(page.locator('.build-body')).toContainText('175.4 ms');
    await expect(page.locator('.build-body')).toContainText('0.824 seconds');
    await expect(page.locator('.build-body')).toContainText('f01');
    await expect(page.locator('.build-body')).toContainText('f10');
    await expect(page.locator('.build-body table')).toHaveCount(1);
    await expect(page.locator('.build-body tbody tr')).toHaveCount(10);

    const visibleText = await page.locator('#dpdp-pipeline').innerText();
    expect(visibleText.includes('\u2014'), 'em dash in visible copy').toBeFalsy();
    expect(visibleText.toLowerCase().includes('evernorth')).toBeFalsy();
    expect(visibleText.toLowerCase().includes('cigna')).toBeFalsy();

    const html = await page.content();
    expect(html.includes('\u2014'), 'em dash in built HTML').toBeFalsy();
    expect(html.includes('&mdash;'), 'mdash entity in built HTML').toBeFalsy();

    const build02 = page.locator('#dpdp-pipeline a[href="/tools/dpdp-act-qa/"]');
    const build03 = page.locator('#dpdp-pipeline a[href="/tools/dpdp-eval-harness/"]');
    await expect(build02).toHaveCount(1);
    await expect(build03).toHaveCount(1);

    const ownWordsText = await page.locator('.build-body p').first().innerText();
    expect(ownWordsText.replace(/\s+/g, ' ').trim()).toBe(OWN_WORDS);

    const domCounts = await page.evaluate(() => {
      const root = document.querySelector('.build-body');
      const wrap = document.querySelector('#dpdp-pipeline');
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
    await saveShot(page, 'build05_top_1280');
    await scrollHeadingToTop(page, '#results');
    await saveShot(page, 'build05_results_1280');
    await scrollHeadingToTop(page, '#limitations');
    await saveShot(page, 'build05_limitations_1280');
    await assertNoOverflow(page);
    await assertNoHiddenAfterScroll(page);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(ROUTE, { waitUntil: 'networkidle' });
    await scrollThroughPage(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await saveShot(page, 'build05_top_390');
    await scrollHeadingToTop(page, '#results');
    await saveShot(page, 'build05_results_390');
    await scrollHeadingToTop(page, '#limitations');
    await saveShot(page, 'build05_limitations_390');
    await assertNoOverflow(page);
    await assertNoHiddenAfterScroll(page);

    const stacked = await page.evaluate(() => {
      const thead = document.querySelector('.eval-block thead') as HTMLElement | null;
      return thead ? getComputedStyle(thead).display === 'none' : false;
    });
    expect(stacked, 'tables stack as cards at 390px').toBeTruthy();
  });

  test('tools index links to Build 05 and back navigation works', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/tools/', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Tools' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Resilient DPDP Request Pipeline/i })).toBeVisible();
    await expect(page.locator('.tool-link[href="/tools/dpdp-resilient-pipeline/"] .tool-meta')).toHaveText(
      'Build 05 · Pipeline · LOCAL SQLITE',
    );
    await scrollThroughPage(page);
    await page.locator('a[href="/tools/dpdp-resilient-pipeline/"]').scrollIntoViewIfNeeded();
    await saveShot(page, 'tools_index_1280');
    await page.getByRole('link', { name: /Resilient DPDP Request Pipeline/i }).click();
    await expect(page).toHaveURL(/\/tools\/dpdp-resilient-pipeline\/?/);
    await page.getByRole('link', { name: /Tools/i }).first().click();
    await expect(page).toHaveURL(/\/tools\/?$/);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/tools/', { waitUntil: 'networkidle' });
    const toolsText = await page.locator('.tools').innerText();
    expect(toolsText.includes('\u2014'), 'em dash on tools index').toBeFalsy();
    expect(toolsText.includes('&mdash;'), 'mdash entity on tools index').toBeFalsy();
    await scrollThroughPage(page);
    await page.locator('a[href="/tools/dpdp-resilient-pipeline/"]').scrollIntoViewIfNeeded();
    await saveShot(page, 'tools_index_390');
    await page.getByRole('link', { name: /Resilient DPDP Request Pipeline/i }).click();
    await expect(page).toHaveURL(/\/tools\/dpdp-resilient-pipeline\/?/);
    await page.locator('.back-link').click();
    await expect(page).toHaveURL(/\/tools\/?$/);
  });
});
