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
const displayedDate = (page) => page.locator('.lead time');

async function calendar(page, issue) {
  if ((await page.locator('.issue-date-picker').getAttribute('open')) === null)
    await page.locator('.issue-date-picker > summary').click();
  await expect(page.locator('.issue-popover')).toBeVisible();
  if (!issue) return;
  const month = issue.briefingDate.slice(0, 7);
  const body = page.locator('.calendar-body');
  const current = await body.getAttribute('data-month');
  if (current === month) return;
  await page.locator('.calendar-title').click();
  const years = Number(month.slice(0, 4)) - Number(current.slice(0, 4));
  for (let i = 0; i < Math.abs(years); i++) {
    await page
      .getByRole('button', {
        name: years > 0 ? '下一年' : '上一年',
        exact: true,
      })
      .click();
  }
  await page.locator(`.calendar-months button[data-month="${month}"]`).click();
  await expect(body).toHaveAttribute('data-month', month);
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

test('tab title leads with the issue month and day on direct load and date changes', async ({
  page,
}) => {
  const oldest = issues.at(-1);
  const titleFor = ({ briefingDate }) =>
    `${briefingDate.slice(5).replace('-', '.')} 科技简报 · ${briefingDate.slice(0, 4)} · Briefing Atlas`;
  await page.goto(`briefings/${oldest.briefingDate}/`);
  await expect(page).toHaveTitle(titleFor(oldest));
  await calendar(page, latest);
  await dateButton(page, latest).click();
  await expect(page).toHaveTitle(titleFor(latest));
  await page.goBack();
  await expect(page).toHaveTitle(titleFor(oldest));
});

test('browsing months keeps the panel size and archive list stable', async ({
  page,
}) => {
  await page.goto('archive/?date=2026-11-01');
  const archive = page.locator('.month-overview button.active');
  await expect(archive).toHaveText('11 月');
  const url = page.url();
  await calendar(page);
  const panel = page.locator('.issue-popover');
  await expect(panel.locator('input')).toHaveCount(0);
  await expect(panel.locator('.calendar-days button')).toHaveCount(42);
  const height = await panel.evaluate((el) => el.offsetHeight);
  expect(height).toBeGreaterThan(0);
  await panel.getByRole('button', { name: '下个月' }).click();
  await expect(panel.locator('.calendar-title')).toHaveText('2026年12月');
  expect(await panel.evaluate((el) => el.offsetHeight)).toBe(height);
  await panel.locator('.calendar-title').click();
  await panel.getByRole('button', { name: '下一年' }).click();
  await expect(panel.locator('.calendar-months button')).toHaveCount(12);
  expect(await panel.evaluate((el) => el.offsetHeight)).toBe(height);
  await panel.locator('[data-month="2027-02"]').click();
  await expect(panel.locator('.calendar-days button')).toHaveCount(42);
  expect(await panel.evaluate((el) => el.offsetHeight)).toBe(height);
  await expect(archive).toHaveText('11 月');
  const box = await panel.boundingBox();
  await page.mouse.click(box.x + 30, box.y + box.height + 20);
  await expect(panel).toBeHidden();
  await expect(page).toHaveURL(url);
  await expect(archive).toHaveText('11 月');
  await calendar(page);
  await expect(panel.locator('.calendar-title')).toHaveText('2026年11月');
});

test('calendar arrow keys stay in the visible picker and date jumps sync across months', async ({
  page,
}) => {
  await page.goto('./');
  await calendar(page, target);
  await dateButton(page, target).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(dateButton(page, alternate)).toBeFocused();
  const otherMonth = issues.find(
    (item) => !item.briefingDate.startsWith(latest.briefingDate.slice(0, 7)),
  );
  await calendar(page, otherMonth);
  await dateButton(page, otherMonth).click();
  await expect(displayedDate(page)).toHaveAttribute(
    'datetime',
    otherMonth.briefingDate,
  );
  await calendar(page);
  await expect(page.locator('.calendar-body')).toHaveAttribute(
    'data-month',
    otherMonth.briefingDate.slice(0, 7),
  );
  await expect(selectedDate(page, otherMonth)).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: '最新一期', exact: true }).click();
  await expect(displayedDate(page)).toHaveAttribute(
    'datetime',
    latest.briefingDate,
  );
  await expect(selectedDate(page, latest)).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('cold date selection responds immediately and preserves the page while loading', async ({
  page,
}, testInfo) => {
  const release = await holdPayload(page, target);
  const documents = [];
  page.on('request', (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame())
      documents.push(request.url());
  });
  await page.goto('./');
  await calendar(page, target);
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
  await expect(displayedDate(page)).toHaveAttribute(
    'datetime',
    latest.briefingDate,
  );
  await page.screenshot({
    path: testInfo.outputPath('date-loading.png'),
    animations: 'disabled',
  });
  release();
  await expect(displayedDate(page)).toHaveAttribute(
    'datetime',
    target.briefingDate,
  );
  await expect(page).toHaveURL(
    new RegExp(`/briefings/${target.briefingDate}/$`),
  );
  await expect(loading).toHaveCount(0);
  await expect(page.locator('.lead .story-content')).toHaveCSS(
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
}) => {
  let requests = 0;
  page.on('request', (request) => {
    if (request.url().includes(`/briefings/${previous.briefingDate}/index.txt`))
      requests++;
  });
  const response = page.waitForResponse(payloadPattern(previous));
  await page.goto('./');
  await response;
  await calendar(page, previous);
  await dateButton(page, previous).click();
  await expect(displayedDate(page)).toHaveAttribute(
    'datetime',
    previous.briefingDate,
  );
  await expect(page).toHaveURL(
    new RegExp(`/briefings/${previous.briefingDate}/$`),
  );
  expect(requests).toBe(1);
});

test('rapid selections commit the last date and history restores calendar selection', async ({
  page,
}) => {
  const release = await holdPayload(page, target);
  await page.goto('./');
  await calendar(page, target);
  await dateButton(page, target).click();
  await expect(page.locator('.briefing-loading-card')).toBeVisible();
  await calendar(page, alternate);
  await dateButton(page, alternate).click();
  await expect(displayedDate(page)).toHaveAttribute(
    'datetime',
    alternate.briefingDate,
  );
  release();
  await expect(selectedDate(page, alternate)).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.goBack();
  await expect(displayedDate(page)).toHaveAttribute(
    'datetime',
    latest.briefingDate,
  );
  await expect(selectedDate(page, latest)).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.goForward();
  await expect(displayedDate(page)).toHaveAttribute(
    'datetime',
    alternate.briefingDate,
  );
  await expect(selectedDate(page, alternate)).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.briefing-loading-card')).toHaveCount(0);
});

test('selecting the displayed issue cancels an in-flight switch on the same route', async ({
  page,
}) => {
  const release = await holdPayload(page, target);
  await page.goto(`briefings/${latest.briefingDate}/`);
  await calendar(page, target);
  await dateButton(page, target).click();
  await expect(page.locator('.briefing-loading-card')).toBeVisible();
  await calendar(page, latest);
  await dateButton(page, latest).click();
  release();
  await expect(page.locator('.briefing-transition-content')).toHaveAttribute(
    'aria-busy',
    'false',
  );
  await expect(page.locator('.briefing-loading-card')).toHaveCount(0);
  await expect(displayedDate(page)).toHaveAttribute(
    'datetime',
    latest.briefingDate,
  );
  await expect(page).toHaveURL(
    new RegExp(`/briefings/${latest.briefingDate}/$`),
  );
});

test('empty dates cancel pending navigation and valid dates clear the empty message', async ({
  page,
}) => {
  const release = await holdPayload(page, target);
  await page.goto('./');
  await calendar(page, target);
  await dateButton(page, target).click();
  await expect(page.locator('.briefing-loading-card')).toBeVisible();
  const nextDay = new Date(latest.briefingDate + 'T00:00:00Z');
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  const emptyDate = nextDay.toISOString().slice(0, 10);
  const empty = { briefingDate: emptyDate };
  await calendar(page, empty);
  await dateButton(page, empty).click();
  release();
  await expect(page.locator('.calendar [role=status]')).toContainText(
    '暂无简报',
  );
  await expect(page.locator('.briefing-loading-card')).toHaveCount(0);
  await expect(displayedDate(page)).toHaveAttribute(
    'datetime',
    latest.briefingDate,
  );
  await calendar(page, alternate);
  await dateButton(page, alternate).click();
  await expect(displayedDate(page)).toHaveAttribute(
    'datetime',
    alternate.briefingDate,
  );
  await expect(page.locator('.calendar [role=status]')).not.toContainText(
    '暂无简报',
  );
});

test('reduced motion, dark mode, narrow widths and slow-network recovery remain usable', async ({
  page,
  isMobile,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const release = await holdPayload(page, target);
  await page.goto('./');
  await page.getByRole('button', { name: '切换深色模式', exact: true }).click();
  await calendar(page, target);
  await dateButton(page, target).click();
  await expect(page.locator('.briefing-loading-card')).toBeVisible();
  for (const selector of [
    '.briefing-page-enter',
    '.lead .story-content',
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
  await expect(displayedDate(page)).toHaveAttribute(
    'datetime',
    target.briefingDate,
  );
  await expect(page.locator('.briefing-loading-card')).toHaveCount(0);
});

test('keyboard intent warms dates while data saving disables speculative requests', async ({
  page,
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
  await calendar(page, target);
  await dateButton(page, target).focus();
  await page.waitForTimeout(1400);
  expect(requests).toHaveLength(0);
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: { saveData: false, effectiveType: '4g' },
    }),
  );
  await calendar(page, alternate);
  const response = page.waitForResponse(payloadPattern(alternate));
  await dateButton(page, alternate).focus();
  await response;
  await page.keyboard.press('Enter');
  await expect(displayedDate(page)).toHaveAttribute(
    'datetime',
    alternate.briefingDate,
  );
  expect(requests).toHaveLength(1);
});
