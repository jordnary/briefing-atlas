import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';

import { galleryCover } from '../../lib/gallery-content.mjs';

const issues = JSON.parse(await readFile('generated/briefings.json', 'utf8'));
const [latest] = issues;
const noOverflow = async (page) =>
  expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    )
    .toBeLessThanOrEqual(0);

test('edition keeps the reading column separate from the wide header and footer', async ({
  page,
  isMobile,
}) => {
  const width = isMobile ? 390 : 1692;
  await page.setViewportSize({ width, height: 900 });
  await page.goto('./');
  await expect(page.locator('.live2d-launcher')).toBeVisible();
  const header = await page.locator('.site-header').boundingBox();
  const footer = await page.locator('.site-footer').boundingBox();
  const main = await page.locator('main').boundingBox();
  const available = await page.locator('html').boundingBox();
  expect(header.width).toBeCloseTo(available.width * 0.9, 1);
  expect(footer.width).toBeCloseTo(header.width, 1);
  expect(footer.x).toBeCloseTo(header.x, 1);
  expect(main.width).toBeCloseTo(isMobile ? header.width : 1260, 1);
  await noOverflow(page);

  const date = page.locator('.issue-date-picker time');
  if (isMobile) {
    await expect(date).toBeHidden();
    return;
  }
  const launcher = await page.locator('.live2d-launcher').boundingBox();
  expect(launcher.x + launcher.width).toBeCloseTo(footer.x + footer.width, 1);
  const picker = await page.locator('.issue-date-picker summary').boundingBox();
  const buttons = page.locator('.header-actions .icon-button');
  await expect(buttons).toHaveCount(3);
  for (const button of await buttons.all()) {
    const box = await button.boundingBox();
    expect(box.y).toBeCloseTo(picker.y, 1);
    expect(box.height).toBeCloseTo(picker.height, 1);
  }
});

test('archive, search and bookmarks align with the daily edition', async ({
  page,
}) => {
  await page.goto('./');
  const main = page.locator('main');
  const edition = await main.boundingBox();
  for (const route of ['archive/', 'search/', 'bookmarks/']) {
    await page.goto(route);
    const box = await main.boundingBox();
    expect(box.x, route).toBeCloseTo(edition.x, 1);
    expect(box.width, route).toBeCloseTo(edition.width, 1);
    await noOverflow(page);
  }
});

test('edition renders published headlines and switches reading views', async ({
  page,
}) => {
  await page.goto('./');
  const lead = page.locator('.lead');
  await expect(lead.getByRole('heading')).toHaveText(latest.stories[0].title);
  await expect(page.locator('.secondary h2')).toHaveText(
    latest.stories.slice(1).map((item) => item.title),
  );
  await expect(page.locator('.calendar')).toBeHidden();
  await expect(page.locator('.live2d-launcher')).toBeVisible();
  await expect(page.locator('.live2d-stage')).toHaveCount(0);
  const settings = page.getByRole('button', { name: '阅读设置', exact: true });
  await settings.click();
  await page.getByRole('menuitem', { name: '展开全文' }).click();
  await expect(page.locator('.expanded-story')).toHaveCount(
    latest.stories.length,
  );
  await noOverflow(page);
  await settings.click();
  await page.getByRole('menuitem', { name: '杂志视图' }).click();
  await expect(page.locator('.expanded-story')).toHaveCount(0);
  await page.locator('.issue-date-picker summary').click();
  await expect(page.locator('.calendar')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.calendar')).toBeHidden();
});

test('missing cover art leaves no blank columns or inaccessible headlines', async ({
  page,
}) => {
  await page.route('**/*', (route) =>
    route.request().resourceType() === 'image'
      ? route.abort()
      : route.continue(),
  );
  await page.goto('./');
  await expect(page.locator('.lead .save-button')).toBeEnabled();
  await expect(page.locator('.lead .story-art')).toHaveCount(0);
  await expect(page.locator('.lead .story-summary')).toBeVisible();
  for (const width of [320, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 860 });
    await noOverflow(page);
    const dx = await page.locator('.lead h1').evaluate((el) => {
      const rect = el.getBoundingClientRect();
      const root = document.documentElement.getBoundingClientRect();
      return Math.abs(
        rect.left + rect.width / 2 - (root.left + root.width / 2),
      );
    });
    expect(dx).toBeLessThan(2);
  }
  await page.locator('.lead .reader-entry').click();
  await expect(page.locator('.reader-article h1')).toHaveText(
    latest.stories[0].title,
  );
});

test('reader has editorial typography on direct entry and stays navigable in dark mode', async ({
  page,
}) => {
  await page.goto(
    'read/' + latest.briefingDate + '/' + latest.stories[0].id + '/',
  );
  await expect(page.locator('.reader-article h1')).toHaveCSS(
    'font-family',
    /Noto Serif SC/,
  );
  await page.getByRole('button', { name: '切换深色模式' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.getByRole('link', { name: '我的收藏' }).click();
  await expect(page.locator('h1')).toHaveText('我的收藏');
  await expect(page.locator('html')).toHaveClass(/dark/);
  await noOverflow(page);
});

test('slow gallery photos replace local artwork only after loading', async ({
  page,
}) => {
  const issue = issues.find(
    (item) =>
      galleryCover(item.stories[0].html) && !item.stories[0].image?.available,
  );
  test.skip(!issue, 'No eligible gallery cover in the archive');
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('https://**/*', async (route) => {
    if (route.request().resourceType() !== 'image') return route.continue();
    await gate;
    await route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><rect width="120" height="60" fill="teal"/></svg>',
    });
  });
  try {
    await page.goto('briefings/' + issue.briefingDate + '/', {
      waitUntil: 'domcontentloaded',
    });
    await expect(page.locator('.lead .save-button')).toBeEnabled();
    await expect(page.locator('.lead .original')).toHaveCount(0);
    await expect(page.locator('.lead .story-summary')).toBeVisible();
  } finally {
    release();
  }
  await expect(page.locator('.lead .original img')).toBeVisible();
  await noOverflow(page);
});
