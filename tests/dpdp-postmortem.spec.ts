import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';

const ROUTE = '/tools/dpdp-act-qa/postmortem-001/';
const SOURCE = 'src/builds/postmortem-001.md';
const screenshotsDir = path.resolve('artifacts', 'playwright');
const agentArtifactsDir = '/opt/cursor/artifacts';

type Counts = { h1: number; h2: number; h3: number; li: number; a: number };

function ensureDirs() {
  fs.mkdirSync(screenshotsDir, { recursive: true });
  fs.mkdirSync(agentArtifactsDir, { recursive: true });
}

async function saveShot(page: import('@playwright/test').Page, name: string) {
  ensureDirs();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(80);
  const file = `${name}.png`;
  const buf = await page.screenshot({ fullPage: true });
  fs.writeFileSync(path.join(screenshotsDir, file), buf);
  fs.writeFileSync(path.join(agentArtifactsDir, file), buf);
}

function countMarkdown(source: string): Counts {
  const lexer = new marked.Lexer({ gfm: true });
  const tokens = lexer.lex(source);
  let h1 = 0,
    h2 = 0,
    h3 = 0,
    li = 0,
    a = 0;
  function walk(toks: any[]) {
    for (const t of toks) {
      if (t.type === 'heading') {
        if (t.depth === 1) h1++;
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
  return { h1, h2, h3, li, a };
}

test.describe('DPDP postmortem 001', () => {
  test('verbatim source counts, styling hooks, and visibility', async ({ page }) => {
    const src = fs.readFileSync(SOURCE, 'utf8');
    expect(src.includes('\u2014'), 'em dash in source markdown').toBeFalsy();
    expect(src.toLowerCase().includes('evernorth')).toBeFalsy();
    const mdCounts = countMarkdown(src);

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(ROUTE, { waitUntil: 'networkidle' });
    await expect(page.locator('article.essay h1')).toHaveText(
      'Postmortem #001: The DPDP Act Q&A tool answered off-topic questions'
    );
    await expect(page.locator('.essay-body')).toContainText(
      'The DPDP Act Q&A tool (Build 02) is a local tool that searches'
    );
    await expect(page.locator('.essay-body')).toContainText(
      'The local tool now refuses when the best BM25 score across the corpus is below 11.0.'
    );
    await expect(page.locator('.essay-body')).toContainText(
      'I can only answer questions about India\'s Digital Personal Data Protection Act 2023 and DPDP Rules 2025.'
    );

    const visibleText = await page.locator('article.essay').innerText();
    expect(visibleText.includes('\u2014'), 'em dash in visible copy').toBeFalsy();
    expect(visibleText.toLowerCase().includes('evernorth')).toBeFalsy();

    const html = await page.content();
    expect(html.includes('\u2014'), 'em dash in built HTML').toBeFalsy();

    const domCounts = await page.evaluate(() => {
      const article = document.querySelector('article.essay');
      const body = document.querySelector('.essay-body');
      if (!article || !body) return null;
      return {
        h1: article.querySelectorAll('h1').length,
        h2: body.querySelectorAll('h2').length,
        h3: body.querySelectorAll('h3').length,
        li: body.querySelectorAll('li').length,
        a: body.querySelectorAll('a[href]').length,
      };
    });
    expect(domCounts).not.toBeNull();
    expect(domCounts!.h1, 'h1 count').toBe(mdCounts.h1);
    expect(domCounts!.h2, 'h2 count').toBe(mdCounts.h2);
    expect(domCounts!.h3, 'h3 count').toBe(mdCounts.h3);
    expect(domCounts!.li, 'li count').toBe(mdCounts.li);
    expect(domCounts!.a, 'a count').toBe(mdCounts.a);

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(150);
    const hiddenCount = await page.evaluate(() => {
      const root = document.querySelector('article.essay') || document.body;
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

    await saveShot(page, 'dpdp-postmortem-001-1280');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(ROUTE, { waitUntil: 'networkidle' });
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(150);
    await saveShot(page, 'dpdp-postmortem-001-390');
  });
});
