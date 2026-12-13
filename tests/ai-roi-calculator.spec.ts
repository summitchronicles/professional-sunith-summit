import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const ROUTE = '/tools/ai-roi-calculator/';
const screenshotsDir = path.resolve('artifacts', 'playwright');
const agentArtifactsDir = '/opt/cursor/artifacts';

function ensureDirs() {
  fs.mkdirSync(screenshotsDir, { recursive: true });
  fs.mkdirSync(agentArtifactsDir, { recursive: true });
}

async function saveShot(page: import('@playwright/test').Page, name: string) {
  ensureDirs();
  // Viewport shot at scroll top keeps the fixed site header at the top
  // (fullPage stitches stamp sticky headers mid-page).
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(80);
  const file = `${name}.png`;
  const buf = await page.screenshot({ fullPage: false });
  fs.writeFileSync(path.join(screenshotsDir, file), buf);
  fs.writeFileSync(path.join(agentArtifactsDir, file), buf);
}

async function assertScrolledToTop(page: import('@playwright/test').Page) {
  const y = await page.evaluate(() => window.scrollY || window.pageYOffset || 0);
  expect(y, 'step transition should reset scroll to top').toBe(0);
}

async function assertHeaderDoesNotOverlap(
  page: import('@playwright/test').Page,
  selector: string
) {
  const overlap = await page.evaluate((sel) => {
    const header = document.querySelector('.header') as HTMLElement | null;
    const el = document.querySelector(sel) as HTMLElement | null;
    if (!header || !el) return null;
    const hb = header.getBoundingClientRect();
    const eb = el.getBoundingClientRect();
    const verticallyOverlaps = eb.top < hb.bottom && eb.bottom > hb.top;
    return { verticallyOverlaps, headerBottom: hb.bottom, elTop: eb.top };
  }, selector);
  expect(overlap, `missing header or ${selector}`).not.toBeNull();
  expect(
    overlap!.verticallyOverlaps,
    `fixed header overlaps ${selector} (headerBottom=${overlap!.headerBottom}, elTop=${overlap!.elTop})`
  ).toBeFalsy();
}

async function assertNoConsoleErrors(page: import('@playwright/test').Page) {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  return () => {
    expect(errors, `console errors: ${errors.join(' | ')}`).toEqual([]);
  };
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
    const root = document.querySelector('#roi-calc') || document.querySelector('main') || document.body;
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

test.describe('AI ROI calculator', () => {
  test('3-step flow, presets, finance drawer, layout guards', async ({ page }) => {
    const flushErrors = await assertNoConsoleErrors(page);

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(ROUTE, { waitUntil: 'networkidle' });

    await expect(page.locator('.roi-title')).toHaveText('Will your AI pitch survive the CFO?');
    await expect(page.locator('.tag')).toHaveText('EXAMPLE NUMBERS');
    await expect(page.locator('#p1')).toBeVisible();
    await expect(page.locator('#p2')).toBeHidden();
    await expect(page.locator('.scard')).toHaveCount(3);
    await expect(page.locator('.scard[aria-pressed="true"] .sname')).toHaveText(
      'Build a new AI system to avoid hiring'
    );

    // Zero em dashes and no employer names in visible calculator copy
    const visibleText = await page.locator('#roi-calc').innerText();
    expect(visibleText.includes('\u2014'), 'em dash in visible copy').toBeFalsy();
    expect(visibleText.toLowerCase().includes('evernorth')).toBeFalsy();
    expect(visibleText.toLowerCase().includes('experian')).toBeFalsy();
    expect(visibleText.includes('I BUILD SYSTEMS THAT SURVIVE PRESSURE')).toBeFalsy();
    await expect(page.locator('.roi-disclaimer')).toHaveText(
      'ALL FIGURES ARE EXAMPLE INPUTS · RUNS IN YOUR BROWSER, NOTHING IS SENT ANYWHERE'
    );

    await saveShot(page, 'ai-roi-step1-1280');
    await assertNoOverflow(page);
    await assertNoHiddenAfterScroll(page);

    // Step 2 via primary CTA
    await page.locator('#to2').click();
    await expect(page.locator('#p2')).toBeVisible();
    await expect(page.locator('#p1')).toBeHidden();
    await assertScrolledToTop(page);
    await expect(page.locator('.stepper button[data-go="2"]')).toHaveClass(/active/);
    await expect(page.locator('#upfrontBuild')).toHaveValue('10');
    await expect(page.locator('#grossMonthlyValue')).toHaveValue('6');
    await expect(page.locator('#monthsToProd')).toHaveValue('3');
    await expect(page.locator('[data-event="avoided_hire"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-rate="50"]')).toHaveAttribute('aria-pressed', 'true');

    // Preset chip
    await page.locator('[data-rate="25"]').click();
    await expect(page.locator('#rateOut')).toHaveText('25%');
    await page.locator('[data-rate="50"]').click();
    await expect(page.locator('#rateOut')).toHaveText('50%');

    await saveShot(page, 'ai-roi-step2-1280');
    await assertNoOverflow(page);

    // Step 3 hire scenario: 1.7 mo vs 8.0 mo
    await page.locator('#to3').click();
    await expect(page.locator('#p3')).toBeVisible();
    await assertScrolledToTop(page);
    await assertHeaderDoesNotOverlap(page, '#hero');
    await assertHeaderDoesNotOverlap(page, '.bars');
    await expect(page.locator('#naive')).toContainText('1.7');
    await expect(page.locator('#real')).toContainText('8.0');
    await expect(page.locator('#verdict')).toContainText('Pays back in 8.0 months');

    // Finance drawer + OpEx/CapEx
    await expect(page.locator('#drawer')).toBeHidden();
    await page.locator('#drawerBtn').click();
    await expect(page.locator('#drawer')).toBeVisible();
    await expect(page.locator('#drawerBtn')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#drawerTxt')).toContainText('Hide');

    // CapEx should change P&L tag, not cash payback
    await page.locator('[data-acct="capex"]').click();
    await expect(page.locator('[data-acct="capex"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#acctTag')).toContainText('CapEx');
    await expect(page.locator('#real')).toContainText('8.0');
    await page.locator('[data-acct="opex"]').click();
    await expect(page.locator('#acctTag')).toContainText('OpEx');

    await page.locator('#drawerBtn').click();
    await expect(page.locator('#drawer')).toBeHidden();

    await saveShot(page, 'ai-roi-step3-1280');
    await assertNoOverflow(page);
    await assertNoHiddenAfterScroll(page);

    // Copilot preset: never pays back
    await page.locator('#again').click();
    await expect(page.locator('#p1')).toBeVisible();
    await assertScrolledToTop(page);
    await page.locator('.scard[data-scenario="copilot_hours"]').click();
    await expect(page.locator('.scard[data-scenario="copilot_hours"]')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await page.locator('#to2').click();
    await page.locator('#to3').click();
    await assertScrolledToTop(page);
    await assertHeaderDoesNotOverlap(page, '#hero');
    await expect(page.locator('#naive')).toContainText('2.4');
    await expect(page.locator('#real')).toHaveText('Never pays back');
    await expect(page.locator('#real')).toHaveClass(/never/);
    await expect(page.locator('#verdict')).toContainText('Never pays back');
    await expect(page.locator('#barNever')).toBeVisible();

    await saveShot(page, 'ai-roi-step3-copilot-1280');
    await assertNoOverflow(page);
    await assertNoHiddenAfterScroll(page);

    // Mobile Step 3
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(ROUTE, { waitUntil: 'networkidle' });
    await page.locator('.scard[data-scenario="avoided_hire"]').click();
    await page.locator('#to2').click();
    await page.locator('#to3').click();
    await expect(page.locator('#real')).toContainText('8.0');
    await assertScrolledToTop(page);
    await assertHeaderDoesNotOverlap(page, '#hero');
    await assertHeaderDoesNotOverlap(page, '.gap');
    await saveShot(page, 'ai-roi-step3-mobile-390');
    await assertNoOverflow(page);
    await assertNoHiddenAfterScroll(page);

    flushErrors();
  });

  test('tools index links to calculator', async ({ page }) => {
    await page.goto('/tools/', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Tools' })).toBeVisible();
    await page.getByRole('link', { name: /Will your AI pitch survive the CFO/i }).click();
    await expect(page).toHaveURL(/\/tools\/ai-roi-calculator\/?/);
  });
});
