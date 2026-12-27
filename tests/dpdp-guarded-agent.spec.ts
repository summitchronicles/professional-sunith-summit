import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';

const ROUTE = '/tools/dpdp-guarded-agent/';
const SOURCE = 'src/builds/04-dpdp-guarded-agent.md';
const screenshotsDir = path.resolve('artifacts', 'playwright');
const agentArtifactsDir = '/opt/cursor/artifacts';

const OWN_WORDS =
  'An agent that can take action is only as safe as the checks it cannot talk its way past. Instead of trusting prompt instructions, I put five guardrails in deterministic code around every tool call, matching MeitY\'s draft AI consultation checklist: verifiable identity, scoped and revocable permissions, a tamper-checked action log, a fail-closed single-use approval gate, and a kill switch with a step cap. Across 12 approved test scenarios, the agent passed 12 of 12 with zero unintended writes: replayed, altered, and expired approvals were blocked, revoked permissions and the kill switch halted the next call, a runaway loop stopped at its step cap, and an edited log line was caught. Even a reworded prompt injection that slipped past the text filter was still stopped because the approval gate refused to run without a real human token. The planner runs locally with scripted steps at ₹0 API cost, so this proves the code guardrails hold before wiring up a live LLM planner.';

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
    const root = document.querySelector('#dpdp-agent') || document.querySelector('main') || document.body;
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

test.describe('Guarded DPDP Tool-Using Agent Build 04', () => {
  test('page copy, guardrail tables, source counts, and layout guards', async ({ page }) => {
    const src = fs.readFileSync(SOURCE, 'utf8');
    expect(src.includes('\u2014'), 'em dash in source markdown').toBeFalsy();
    expect(src.includes('&mdash;'), 'mdash entity in source markdown').toBeFalsy();
    expect(src).toContain(OWN_WORDS);
    const mdCounts = countMarkdown(src);

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(ROUTE, { waitUntil: 'networkidle' });

    await expect(page.locator('.agent-title')).toHaveText('Guarded DPDP Tool-Using Agent');
    await expect(page.locator('.kicker')).toHaveText('Build 04 · Useful AI');
    await expect(page.locator('.tag')).toHaveText('GUARDED LOCAL');
    await expect(page.locator('.sub')).toHaveText(
      'An agent that can act is only as safe as the checks it cannot talk its way past.',
    );
    await expect(page.locator('.build-body')).toContainText(OWN_WORDS);
    await expect(page.getByRole('heading', { name: 'In my own words' })).toBeVisible();
    await expect(page.locator('.build-body')).toContainText('Verifiable identity');
    await expect(page.locator('.build-body')).toContainText('Scoped and revocable permissions');
    await expect(page.locator('.build-body')).toContainText('Human confirmation, fail-closed');
    await expect(page.locator('.build-body')).toContainText('search_dpdp_law');
    await expect(page.locator('.build-body')).toContainText('send_notice_externally');
    await expect(page.locator('.build-body')).toContainText('20261227-224646_guardrails.json');
    await expect(page.locator('.build-body')).toContainText('12/12 PASS');
    await expect(page.locator('.build-body')).toContainText('859.6 ms');
    await expect(page.locator('.build-body')).toContainText('halted_max_steps');
    await expect(page.locator('.build-body table')).toHaveCount(3);

    const visibleText = await page.locator('#dpdp-agent').innerText();
    expect(visibleText.includes('\u2014'), 'em dash in visible copy').toBeFalsy();
    expect(visibleText.toLowerCase().includes('evernorth')).toBeFalsy();
    expect(visibleText.toLowerCase().includes('cigna')).toBeFalsy();

    const html = await page.content();
    expect(html.includes('\u2014'), 'em dash in built HTML').toBeFalsy();
    expect(html.includes('&mdash;'), 'mdash entity in built HTML').toBeFalsy();

    const build02 = page.locator('#dpdp-agent a[href="/tools/dpdp-act-qa/"]');
    await expect(build02).toHaveCount(1);

    const ownWordsText = await page.locator('.build-body p').first().innerText();
    expect(ownWordsText.replace(/\s+/g, ' ').trim()).toBe(OWN_WORDS);

    const domCounts = await page.evaluate(() => {
      const root = document.querySelector('.build-body');
      const wrap = document.querySelector('#dpdp-agent');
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
    await saveShot(page, 'build04_top_1280');
    await scrollHeadingToTop(page, '#safeguards');
    await saveShot(page, 'build04_safeguards_1280');
    await scrollHeadingToTop(page, '#results');
    await saveShot(page, 'build04_results_1280');
    await assertNoOverflow(page);
    await assertNoHiddenAfterScroll(page);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(ROUTE, { waitUntil: 'networkidle' });
    await scrollThroughPage(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await saveShot(page, 'build04_top_390');
    await scrollHeadingToTop(page, '#safeguards');
    await saveShot(page, 'build04_safeguards_390');
    await scrollHeadingToTop(page, '#results');
    await saveShot(page, 'build04_results_390');
    await assertNoOverflow(page);
    await assertNoHiddenAfterScroll(page);

    const stacked = await page.evaluate(() => {
      const thead = document.querySelector('.eval-block thead') as HTMLElement | null;
      return thead ? getComputedStyle(thead).display === 'none' : false;
    });
    expect(stacked, 'tables stack as cards at 390px').toBeTruthy();
  });

  test('tools index links to Build 04 and back navigation works', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/tools/', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Tools' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Guarded DPDP Tool-Using Agent/i })).toBeVisible();
    await expect(page.locator('.tool-link[href="/tools/dpdp-guarded-agent/"] .tool-meta')).toHaveText(
      'Build 04 · Agent · GUARDED LOCAL',
    );
    await scrollThroughPage(page);
    await page.locator('a[href="/tools/dpdp-guarded-agent/"]').scrollIntoViewIfNeeded();
    await saveShot(page, 'tools_index_1280');
    await page.getByRole('link', { name: /Guarded DPDP Tool-Using Agent/i }).click();
    await expect(page).toHaveURL(/\/tools\/dpdp-guarded-agent\/?/);
    await page.getByRole('link', { name: /Tools/i }).first().click();
    await expect(page).toHaveURL(/\/tools\/?$/);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/tools/', { waitUntil: 'networkidle' });
    const toolsText = await page.locator('.tools').innerText();
    expect(toolsText.includes('\u2014'), 'em dash on tools index').toBeFalsy();
    await scrollThroughPage(page);
    await page.locator('a[href="/tools/dpdp-guarded-agent/"]').scrollIntoViewIfNeeded();
    await saveShot(page, 'tools_index_390');
    await page.getByRole('link', { name: /Guarded DPDP Tool-Using Agent/i }).click();
    await expect(page).toHaveURL(/\/tools\/dpdp-guarded-agent\/?/);
    await page.locator('.back-link').click();
    await expect(page).toHaveURL(/\/tools\/?$/);
  });
});
