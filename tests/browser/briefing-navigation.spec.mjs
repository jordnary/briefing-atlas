import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';

const issues = JSON.parse(await readFile('generated/briefings.json', 'utf8'));
const [latest, previous, , , target, alternate] = issues;
const dateButton = (page, issue) =>
  page.locator(`button[data-date="${issue.briefingDate}"]:visible`);
const selectedDate = (page, issue) =>
  page.locator(`button[data-date="${issue.briefingDate}"]`).first();
const payloadPattern = (issue) =>
  `**/briefings/${issue.briefingDate}/index.txt*`;
const heading = (page) => page.locator('.issue-heading h1');

async function calendar(page, isMobile) {
  if (
    isMobile &&
    (await page.locator('.mobile-calendar').getAttribute('open')) === null
  )
    await page.locator('.mobile-calendar > summary').click();
}

async function holdPayload(page, issue) {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await page.route(payloadPattern(issue), async (route) => {
    await gate;
    await route.continue();
  });
  return release;
}

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => {
    throw error;
  });
});

test('calendar arrow keys stay in the visible picker and date jumps sync across months', async ({
  page,
  isMobile,
}) => {
  await page.goto('./');
  await calendar(page, isMobile);
  await dateButton(page, target).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(dateButton(page, alternate)).toBeFocused();
  const otherMonth = issues.find(
    (item) => !item.briefingDate.startsWith(latest.briefingDate.slice(0, 7)),
  );
  await page
    .locator('input[aria-label="日期直达"]:visible')
    .fill(otherMonth.briefingDate);
  await expect(heading(page)).toContainText(
    otherMonth.briefingDate.replaceAll('-', '.'),
  );
  await calendar(page, isMobile);
  await expect(
    page.locator('input[aria-label="简报年月"]:visible'),
  ).toHaveValue(otherMonth.briefingDate.slice(0, 7));
  await expect(selectedDate(page, otherMonth)).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.locator('button.calendar-latest:visible').click();
  await expect(heading(page)).toContainText(
    latest.briefingDate.replaceAll('-', '.'),
  );
  await expect(selectedDate(page, latest)).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('cold date selection responds immediately and preserves the page while loading', async ({
  page,
  isMobile,
}, testInfo) => {
  const release = await holdPayload(page, target);
  const documents = [];
  page.on('request', (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame())
      documents.push(request.url());
  });
  await page.goto('./');
  await calendar(page, isMobile);
  await dateButton(page, target).click();
  await expect(selectedDate(page, target)).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(selectedDate(page, target)).toHaveAttribute(
    'data-pending',
    'true',
  );
  await expect(page.locator('.briefing-transition-content')).toHaveAttribute(
    'aria-busy',
    'true',
  );
  const loading = page.getByRole('region', { name: '简报加载状态' });
  await expect(loading).toBeVisible();
  await expect(loading).toContainText(target.briefingDate.replaceAll('-', '.'));
  await expect(heading(page)).toContainText(
    latest.briefingDate.replaceAll('-', '.'),
  );
  await page.screenshot({
    path: testInfo.outputPath('date-loading.png'),
    animations: 'disabled',
  });
  release();
  await expect(heading(page)).toContainText(
    target.briefingDate.replaceAll('-', '.'),
  );
  await expect(page).toHaveURL(
    new RegExp(`/briefings/${target.briefingDate}/$`),
  );
  await expect(loading).toHaveCount(0);
  await expect(page.locator('.briefing-page-enter')).toHaveCSS(
    'animation-name',
    'briefing-enter',
  );
  await expect(selectedDate(page, target)).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(documents).toHaveLength(1);
});

test('adjacent prefetch is reused without a document reload or another payload request', async ({
  page,
  isMobile,
}) => {
  let requests = 0;
  page.on('request', (request) => {
    if (request.url().includes(`/briefings/${previous.briefingDate}/index.txt`))
      requests++;
  });
  const response = page.waitForResponse(payloadPattern(previous));
  await page.goto('./');
  await response;
  await calendar(page, isMobile);
  await dateButton(page, previous).click();
  await expect(heading(page)).toContainText(
    previous.briefingDate.replaceAll('-', '.'),
  );
  await expect(page).toHaveURL(
    new RegExp(`/briefings/${previous.briefingDate}/$`),
  );
  expect(requests).toBe(1);
});

test('rapid selections commit the last date and history restores calendar selection', async ({
  page,
  isMobile,
}) => {
  const release = await holdPayload(page, target);
  await page.goto('./');
  await calendar(page, isMobile);
  await dateButton(page, target).click();
  await expect(page.locator('.briefing-loading-card')).toBeVisible();
  await calendar(page, isMobile);
  await dateButton(page, alternate).click();
  await expect(heading(page)).toContainText(
    alternate.briefingDate.replaceAll('-', '.'),
  );
  release();
  await expect(selectedDate(page, alternate)).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.goBack();
  await expect(heading(page)).toContainText(
    latest.briefingDate.replaceAll('-', '.'),
  );
  await expect(selectedDate(page, latest)).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.goForward();
  await expect(heading(page)).toContainText(
    alternate.briefingDate.replaceAll('-', '.'),
  );
  await expect(selectedDate(page, alternate)).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.briefing-loading-card')).toHaveCount(0);
});

test('selecting the displayed issue cancels an in-flight switch on the same route', async ({
  page,
  isMobile,
}) => {
  const release = await holdPayload(page, target);
  await page.goto(`briefings/${latest.briefingDate}/`);
  await calendar(page, isMobile);
  await dateButton(page, target).click();
  await expect(page.locator('.briefing-loading-card')).toBeVisible();
  await calendar(page, isMobile);
  await dateButton(page, latest).click();
  release();
  await expect(page.locator('.briefing-transition-content')).toHaveAttribute(
    'aria-busy',
    'false',
  );
  await expect(page.locator('.briefing-loading-card')).toHaveCount(0);
  await expect(heading(page)).toContainText(
    latest.briefingDate.replaceAll('-', '.'),
  );
  await expect(page).toHaveURL(
    new RegExp(`/briefings/${latest.briefingDate}/$`),
  );
});

test('empty dates cancel pending navigation and valid dates clear the empty message', async ({
  page,
  isMobile,
}) => {
  const release = await holdPayload(page, target);
  await page.goto('./');
  await calendar(page, isMobile);
  await dateButton(page, target).click();
  await expect(page.locator('.briefing-loading-card')).toBeVisible();
  await calendar(page, isMobile);
  const jump = page.locator('input[aria-label="日期直达"]:visible');
  await jump.fill('2026-09-30');
  release();
  await expect(page.locator('.calendar-empty:visible')).toContainText(
    '2026-09-30 暂无简报',
  );
  await expect(page.locator('.briefing-loading-card')).toHaveCount(0);
  await expect(heading(page)).toContainText(
    latest.briefingDate.replaceAll('-', '.'),
  );
  await dateButton(page, alternate).click();
  await expect(heading(page)).toContainText(
    alternate.briefingDate.replaceAll('-', '.'),
  );
  await expect(page.locator('.calendar-empty:visible')).toHaveCount(0);
});

test('reduced motion, dark mode, narrow widths and slow-network recovery remain usable', async ({
  page,
  isMobile,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const release = await holdPayload(page, target);
  await page.goto('./');
  await calendar(page, isMobile);
  await page.getByRole('button', { name: '切换深色模式', exact: true }).click();
  await dateButton(page, target).click();
  await expect(page.locator('.briefing-loading-card')).toBeVisible();
  for (const selector of [
    '.briefing-page-enter',
    '.briefing-loading-card',
    '.briefing-loading-spinner',
    '.briefing-loading-track > span',
  ])
    await expect(page.locator(selector)).toHaveCSS('animation-name', 'none');
  if (isMobile) await page.setViewportSize({ width: 320, height: 740 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath('date-loading-dark.png'),
    animations: 'disabled',
  });
  const direct = page.getByRole('link', { name: '直接打开', exact: true });
  await expect(direct).toBeVisible({ timeout: 11000 });
  await expect(direct).toHaveAttribute(
    'href',
    new RegExp(`/briefings/${target.briefingDate}/$`),
  );
  await direct.click();
  release();
  await expect(heading(page)).toContainText(
    target.briefingDate.replaceAll('-', '.'),
  );
  await expect(page.locator('.briefing-loading-card')).toHaveCount(0);
});

test('keyboard intent warms dates while data saving disables speculative requests', async ({
  page,
  isMobile,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: { saveData: true, effectiveType: '4g' },
    }),
  );
  const requests = [];
  page.on('request', (request) => {
    if (/\/briefings\/.*\/index.txt/.test(request.url()))
      requests.push(request.url());
  });
  await page.goto('./');
  await calendar(page, isMobile);
  await dateButton(page, target).focus();
  await page.waitForTimeout(1400);
  expect(requests).toHaveLength(0);
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: { saveData: false, effectiveType: '4g' },
    }),
  );
  const response = page.waitForResponse(payloadPattern(alternate));
  await dateButton(page, alternate).focus();
  await response;
  await page.keyboard.press('Enter');
  await expect(heading(page)).toContainText(
    alternate.briefingDate.replaceAll('-', '.'),
  );
  expect(requests).toHaveLength(1);
});
