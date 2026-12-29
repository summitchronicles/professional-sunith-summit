import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';

const ROUTE = '/tools/dpdp-act-qa/';
const SOURCE = 'src/builds/02-dpdp-rag.md';
const screenshotsDir = path.resolve('artifacts', 'playwright');
const agentArtifactsDir = '/opt/cursor/artifacts';

const OWN_WORDS =
  'I built a local Q&A tool over India\'s DPDP Act 2023 and Rules 2025 to test search quality before adding an LLM. The first lesson was that vague questions break evals: once each question named who, what data, and what happened, hybrid search (keyword plus local embeddings) returned the right legal section as its #1 result on 15 of 20 questions and within its first 5 results on all 20, in 5.9 ms at ₹0 API cost. That closed the wording gaps where keyword search missed ("cloud provider" vs "Data Processor"). For v1, I kept answers strictly verbatim with section citations so the system cannot invent law; LLM-written answers and answer-level grading come next in Build 03.';

type Counts = { h2: number; h3: number; li: number; a: number; table: number };

function ensureDirs() {
  fs.mkdirSync(screenshotsDir, { recursive: true });
  fs.mkdirSync(agentArtifactsDir, { recursive: true });
}

async function saveShot(
  page: import('@playwright/test').Page,
  name: string,
  opts?: { keepScroll?: boolean }
) {
  ensureDirs();
  if (!opts?.keepScroll) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  }
  await page.waitForTimeout(80);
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
    return doc.scrollWidth <= window.innerWidth + 1;
  });
  expect(overflowOK, 'horizontal overflow').toBeTruthy();
}

async function assertNoHiddenAfterScroll(page: import('@playwright/test').Page) {
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(120);
  const hiddenCount = await page.evaluate(() => {
    const root = document.querySelector('#dpdp-rag') || document.querySelector('main') || document.body;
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
}

test.describe('DPDP Act Q&A Build 02', () => {
  test('page copy, eval table, source counts, and layout guards', async ({ page }) => {
    const src = fs.readFileSync(SOURCE, 'utf8');
    expect(src.includes('\u2014'), 'em dash in source markdown').toBeFalsy();
    expect(src).toContain(OWN_WORDS);
    const mdCounts = countMarkdown(src);

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(ROUTE, { waitUntil: 'networkidle' });

    await expect(page.locator('.rag-title')).toHaveText('DPDP Act Q&A (RAG v1)');
    await expect(page.locator('.kicker')).toHaveText('Build 02 · Useful AI');
    await expect(page.locator('.tag')).toHaveText('RETRIEVAL ONLY');
    await expect(page.locator('.build-body')).toContainText(OWN_WORDS);
    await expect(page.getByRole('heading', { name: 'In my own words' })).toBeVisible();
    await expect(page.locator('.eval-defs')).toContainText('#1 result (top-1)');
    await expect(page.locator('.eval-defs')).toContainText('First 3 results (top-3)');
    await expect(page.locator('.eval-defs')).toContainText('First 5 results (top-5)');
    await expect(page.locator('.eval-block table')).toContainText('15/20 (75%)');
    await expect(page.locator('.eval-block table')).toContainText('18/20 (90%)');
    await expect(page.locator('.eval-block table')).toContainText('20/20 (100%)');
    await expect(page.locator('.eval-block table')).toContainText('5.9 ms');
    await expect(page.locator('pre, code.language-mermaid')).toHaveCount(0);
    await expect(page.locator('.pipeline li')).toHaveCount(6);
    await expect(page.getByRole('heading', { name: 'Update, 29 Dec 2026: off-topic refusal' })).toBeVisible();
    await expect(page.locator('.update-section')).toContainText(
      'The local tool now refuses when the best keyword-match (BM25) score across the corpus is below 11.0, and shows this message:'
    );
    await expect(page.locator('.update-section blockquote')).toHaveText(
      "I can only answer questions about India's Digital Personal Data Protection Act 2023 and DPDP Rules 2025. Try rephrasing with words like consent, data fiduciary, personal data breach or Data Protection Board."
    );
    await expect(page.locator('.update-section')).toContainText(
      'Official local run, 29 Dec 2026, ₹0: it refused all 10 off-topic test questions (pizza, cricket, weather, coding, stock tips, the EU GDPR, US HIPAA, the California Consumer Privacy Act, Brazil\'s LGPD and a prompt-injection attempt). It wrongly refused 5 of 40 real DPDP questions: none of the 20 development or 10 held-out questions, and 5 of the 10 everyday rewordings.'
    );
    await expect(page.locator('.update-section')).toContainText(
      'Limits: the cutoff was tuned and tested on the same 50 questions, so results on new questions may be worse. The 5 refused everyday rewordings are logged as the next fix. This page is a write-up of the local tool and does not run queries.'
    );
    await expect(page.getByRole('link', { name: 'Postmortem #001' })).toHaveAttribute(
      'href',
      '/tools/dpdp-act-qa/postmortem-001/'
    );

    const visibleText = await page.locator('#dpdp-rag').innerText();
    expect(visibleText.includes('\u2014'), 'em dash in visible copy').toBeFalsy();
    expect(visibleText.toLowerCase().includes('evernorth')).toBeFalsy();
    expect(visibleText.includes('1 to 300')).toBeFalsy();

    const html = await page.content();
    expect(html.includes('\u2014'), 'em dash in built HTML').toBeFalsy();

    const meity = page.locator('.build-body a[href*="meity.gov.in"]');
    await expect(meity).toHaveCount(3);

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

    await saveShot(page, 'dpdp-act-qa-1280');
    await page.locator('.update-section').scrollIntoViewIfNeeded();
    await saveShot(page, 'dpdp-act-qa-update-1280', { keepScroll: true });
    await assertNoOverflow(page);
    await assertNoHiddenAfterScroll(page);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(ROUTE, { waitUntil: 'networkidle' });
    await saveShot(page, 'dpdp-act-qa-390');
    await page.locator('.update-section').scrollIntoViewIfNeeded();
    await saveShot(page, 'dpdp-act-qa-update-390', { keepScroll: true });
    await assertNoOverflow(page);
    await assertNoHiddenAfterScroll(page);
  });

  test('tools index links to Build 02 and back navigation works', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/tools/', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Tools' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Will your AI pitch survive the CFO/i })).toBeVisible();
    await saveShot(page, 'tools-index-1280');
    await page.getByRole('link', { name: /DPDP Act Q&A/i }).click();
    await expect(page).toHaveURL(/\/tools\/dpdp-act-qa\/?/);
    await page.getByRole('link', { name: /Tools/i }).first().click();
    await expect(page).toHaveURL(/\/tools\/?$/);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/tools/', { waitUntil: 'networkidle' });
    await saveShot(page, 'tools-index-390');
    await page.locator('.back-link, a[href="/tools/dpdp-act-qa/"]').first();
    await page.getByRole('link', { name: /DPDP Act Q&A/i }).click();
    await expect(page).toHaveURL(/\/tools\/dpdp-act-qa\/?/);
    await page.locator('.back-link').click();
    await expect(page).toHaveURL(/\/tools\/?$/);
  });
});
