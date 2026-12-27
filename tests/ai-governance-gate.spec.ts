import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';

const ROUTE = '/tools/ai-governance-gate/';
const SOURCE = 'src/builds/06-ai-governance-gate.md';
const screenshotsDir = path.resolve('artifacts', 'playwright');
const agentArtifactsDir = '/opt/cursor/artifacts';

const OWN_WORDS =
  'Governance earns business trust when every safety claim is checked against saved evidence, not taken on faith. I distilled my four local DPDP builds into one reusable four-layer architecture (grounded answers, measured quality, guarded actions, durable processing) and 12 approved controls that return one verdict: ship, conditional pilot, or block. Across 8 test systems, the gate returned the expected verdict 8 of 8 times in 29.9 ms at ₹0 API cost, blocking missing citations, unapproved writes, duplicate work after crashes, and pilots without a named owner or spend cap. Run directly against the saved results of my own four builds, it passed 12 of 12 controls and returned ship. Two honest limits stay visible: the DPDP search tool still returns closest passages instead of refusing off-topic questions, and everything runs locally on one machine, proving the governance rules before scaling to production, not production itself.';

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
    const root = document.querySelector('#ai-gate') || document.querySelector('main') || document.body;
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

test.describe('AI Reference Architecture & Governance Gate Build 06', () => {
  test('page copy, controls, results, source counts, and layout guards', async ({ page }) => {
    const src = fs.readFileSync(SOURCE, 'utf8');
    expect(src.includes('\u2014'), 'em dash in source markdown').toBeFalsy();
    expect(src.includes('&mdash;'), 'mdash entity in source markdown').toBeFalsy();
    expect(src).toContain(OWN_WORDS);
    const mdCounts = countMarkdown(src);

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(ROUTE, { waitUntil: 'networkidle' });

    await expect(page.locator('.gate-title')).toHaveText('AI Reference Architecture & Governance Gate');
    await expect(page.locator('.kicker')).toHaveText('BUILD 06 · ORGANIZATIONAL CLARITY');
    await expect(page.locator('.tag')).toHaveText('LOCAL GATE');
    await expect(page.locator('.sub')).toHaveText(
      'Governance earns business trust when every safety claim is checked against saved evidence, not taken on faith.',
    );
    await expect(page.locator('.build-body')).toContainText(OWN_WORDS);
    await expect(page.getByRole('heading', { name: 'In my own words' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'The 4-layer architecture & executive trade-offs' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'The 12 approved controls (live audit: SHIP 12/12)' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Official verified final run (27 Dec 2026)' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Plain-English glossary' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Honest limits' })).toBeVisible();
    await expect(page.locator('.build-body')).toContainText('Hit@5');
    await expect(page.locator('.build-body')).toContainText('Hit@1');
    await expect(page.locator('.build-body')).toContainText('Held-out set');
    await expect(page.locator('.build-body')).toContainText('Paraphrase set');
    await expect(page.locator('.build-body')).toContainText('Fail-closed');
    await expect(page.locator('.build-body')).toContainText('Hash chain');
    await expect(page.locator('.build-body')).toContainText('Idempotency key');
    await expect(page.locator('.build-body')).toContainText('Transactional outbox');
    await expect(page.locator('.build-body')).toContainText('Dead-letter queue');
    await expect(page.locator('.build-body')).toContainText('Compare-and-set');
    await expect(page.locator('.build-body')).toContainText('20261227-232303_governance.json');
    await expect(page.locator('.build-body')).toContainText('8/8');
    await expect(page.locator('.build-body')).toContainText('29.9 ms');
    await expect(page.locator('.build-body')).toContainText('c01');
    await expect(page.locator('.build-body')).toContainText('c12');
    await expect(page.locator('.build-body')).toContainText('p01');
    await expect(page.locator('.build-body')).toContainText('p08');
    await expect(page.locator('.build-body')).toContainText('CONDITIONAL_PILOT');
    await expect(page.locator('.build-body')).toContainText('Known gap in Build 02 v1');
    await expect(page.locator('.build-body table')).toHaveCount(3);
    await expect(page.locator('.build-body table').nth(0).locator('tbody tr')).toHaveCount(4);
    await expect(page.locator('.build-body table').nth(1).locator('tbody tr')).toHaveCount(12);
    await expect(page.locator('.build-body table').nth(2).locator('tbody tr')).toHaveCount(8);

    const visibleText = await page.locator('#ai-gate').innerText();
    expect(visibleText.includes('\u2014'), 'em dash in visible copy').toBeFalsy();
    expect(visibleText.toLowerCase().includes('evernorth')).toBeFalsy();
    expect(visibleText.toLowerCase().includes('cigna')).toBeFalsy();

    const html = await page.content();
    expect(html.includes('\u2014'), 'em dash in built HTML').toBeFalsy();
    expect(html.includes('&mdash;'), 'mdash entity in built HTML').toBeFalsy();

    await expect(page.locator('#ai-gate a[href="/tools/dpdp-act-qa/"]')).toHaveCount(1);
    await expect(page.locator('#ai-gate a[href="/tools/dpdp-eval-harness/"]')).toHaveCount(1);
    await expect(page.locator('#ai-gate a[href="/tools/dpdp-guarded-agent/"]')).toHaveCount(1);
    await expect(page.locator('#ai-gate a[href="/tools/dpdp-resilient-pipeline/"]')).toHaveCount(1);

    const ownWordsText = await page.locator('.build-body p').first().innerText();
    expect(ownWordsText.replace(/\s+/g, ' ').trim()).toBe(OWN_WORDS);

    const domCounts = await page.evaluate(() => {
      const root = document.querySelector('.build-body');
      const wrap = document.querySelector('#ai-gate');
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
    await saveShot(page, 'build06_top_1280');
    await scrollHeadingToTop(page, '#controls');
    await saveShot(page, 'build06_controls_1280');
    await scrollHeadingToTop(page, '#results');
    await saveShot(page, 'build06_results_1280');
    await scrollHeadingToTop(page, '#limitations');
    await saveShot(page, 'build06_limitations_1280');
    await assertNoOverflow(page);
    await assertNoHiddenAfterScroll(page);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(ROUTE, { waitUntil: 'networkidle' });
    await scrollThroughPage(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await saveShot(page, 'build06_top_390');
    await scrollHeadingToTop(page, '#controls');
    await saveShot(page, 'build06_controls_390');
    await scrollHeadingToTop(page, '#results');
    await saveShot(page, 'build06_results_390');
    await scrollHeadingToTop(page, '#limitations');
    await saveShot(page, 'build06_limitations_390');
    await assertNoOverflow(page);
    await assertNoHiddenAfterScroll(page);

    const stacked = await page.evaluate(() => {
      const heads = Array.from(document.querySelectorAll('.eval-block thead')) as HTMLElement[];
      return heads.length === 3 && heads.every((thead) => getComputedStyle(thead).display === 'none');
    });
    expect(stacked, 'tables stack as cards at 390px').toBeTruthy();
  });

  test('tools index lists Builds 01-06 and back navigation works', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/tools/', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Tools' })).toBeVisible();
    await expect(page.locator('.tool-link')).toHaveCount(6);
    await expect(page.locator('.tool-link[href="/tools/ai-roi-calculator/"]')).toBeVisible();
    await expect(page.locator('.tool-link[href="/tools/dpdp-act-qa/"]')).toBeVisible();
    await expect(page.locator('.tool-link[href="/tools/dpdp-eval-harness/"]')).toBeVisible();
    await expect(page.locator('.tool-link[href="/tools/dpdp-guarded-agent/"]')).toBeVisible();
    await expect(page.locator('.tool-link[href="/tools/dpdp-resilient-pipeline/"]')).toBeVisible();
    await expect(page.getByRole('link', { name: /AI Reference Architecture & Governance Gate/i })).toBeVisible();
    await expect(page.locator('.tool-link[href="/tools/ai-governance-gate/"] .tool-meta')).toHaveText(
      'Build 06 · Governance · LOCAL GATE',
    );
    await expect(page.locator('.tool-link[href="/tools/ai-governance-gate/"] .tool-title')).toHaveText(
      'AI Reference Architecture & Governance Gate',
    );
    await expect(page.locator('.tool-link[href="/tools/ai-governance-gate/"] .tool-copy')).toContainText(
      'A four-layer reference architecture and 12-control evidence gate that audits saved test runs and returns ship, conditional pilot, or block.',
    );
    await scrollThroughPage(page);
    await page.locator('a[href="/tools/ai-governance-gate/"]').scrollIntoViewIfNeeded();
    await saveShot(page, 'tools_index_build06_1280');
    await page.screenshot({
      path: path.join(agentArtifactsDir, 'tools_index_build06_full_1280.png'),
      fullPage: true,
    });
    await page.getByRole('link', { name: /AI Reference Architecture & Governance Gate/i }).click();
    await expect(page).toHaveURL(/\/tools\/ai-governance-gate\/?/);
    await page.getByRole('link', { name: /Tools/i }).first().click();
    await expect(page).toHaveURL(/\/tools\/?$/);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/tools/', { waitUntil: 'networkidle' });
    const toolsText = await page.locator('.tools').innerText();
    expect(toolsText.includes('\u2014'), 'em dash on tools index').toBeFalsy();
    expect(toolsText.includes('&mdash;'), 'mdash entity on tools index').toBeFalsy();
    await expect(page.locator('.tool-link')).toHaveCount(6);
    await expect(page.locator('.tool-link[href="/tools/ai-roi-calculator/"]')).toBeVisible();
    await expect(page.locator('.tool-link[href="/tools/dpdp-act-qa/"]')).toBeVisible();
    await expect(page.locator('.tool-link[href="/tools/dpdp-eval-harness/"]')).toBeVisible();
    await expect(page.locator('.tool-link[href="/tools/dpdp-guarded-agent/"]')).toBeVisible();
    await expect(page.locator('.tool-link[href="/tools/dpdp-resilient-pipeline/"]')).toBeVisible();
    await expect(page.locator('.tool-link[href="/tools/ai-governance-gate/"]')).toBeVisible();
    await scrollThroughPage(page);
    await page.locator('a[href="/tools/ai-governance-gate/"]').scrollIntoViewIfNeeded();
    await saveShot(page, 'tools_index_build06_390');
    await page.screenshot({
      path: path.join(agentArtifactsDir, 'tools_index_build06_full_390.png'),
      fullPage: true,
    });
    await assertNoOverflow(page);
    await page.getByRole('link', { name: /AI Reference Architecture & Governance Gate/i }).click();
    await expect(page).toHaveURL(/\/tools\/ai-governance-gate\/?/);
    await page.locator('.back-link').click();
    await expect(page).toHaveURL(/\/tools\/?$/);
  });
});
