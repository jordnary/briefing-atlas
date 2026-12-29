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

test('only the collapsed calendar icon shows the short hover hint', async ({
  page,
  isMobile,
}) => {
  await page.goto('./');
  const trigger = page.locator('.issue-date-picker > summary');
  const tooltip = () =>
    trigger.evaluate((el) => {
      const style = getComputedStyle(el, '::after');
      return style.display === 'none' ? 'none' : style.content;
    });
  await page.setViewportSize({ width: 851, height: 844 });
  await trigger.hover();
  expect(await tooltip()).toBe('none');
  await page.setViewportSize({ width: 490, height: 844 });
  await trigger.hover();
  expect(await tooltip()).toBe(isMobile ? 'none' : '"切换简报日期"');
  await trigger.click();
  await expect(page.locator('.calendar')).toBeVisible();
  expect(await tooltip()).toBe('none');
});

test('selected months and calendar days share hover and press feedback', async ({
  page,
  isMobile,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('archive/?date=2026-07-01');

  async function feedback(button, surface = button) {
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    const background = () =>
      surface.evaluate((el) => getComputedStyle(el).backgroundColor);
    const color = await surface.evaluate((el) => getComputedStyle(el).color);
    const idle = await background();
    expect(color).not.toBe(idle);

    await button.hover();
    const hovered = await background();
    if (isMobile) expect(hovered).toBe(idle);
    else expect(hovered).not.toBe(idle);
    await expect(surface).toHaveCSS('color', color);

    await page.mouse.down();
    const pressed = await background();
    expect(pressed).not.toBe(hovered);
    expect(pressed).not.toBe(idle);
    await expect(surface).toHaveCSS('color', color);
    await page.mouse.up();
    return { color, idle, hovered, pressed };
  }

  const july = page.getByRole('button', { name: '7 月', exact: true });
  const month = await feedback(july);
  await july.press('Space');
  await expect(july).toBeFocused();
  await expect(july).toHaveCSS('color', month.color);
  await expect(july).toHaveCSS('background-color', month.hovered);

  await page.locator('.issue-date-picker summary').click();
  const day = page.locator('button[data-date="2026-07-01"]:visible');
  const date = await feedback(day, day.locator('span'));
  expect(date.idle).toBe(month.idle);
  expect(date.hovered).toBe(month.hovered);
  expect(date.pressed).toBe(month.pressed);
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

test('slow gallery photos reserve their space without fetching decoration', async ({
  page,
}) => {
  const issue = issues.find(
    (item) =>
      galleryCover(item.stories[0].html) && !item.stories[0].image?.available,
  );
  test.skip(!issue, 'No eligible gallery cover in the archive');
  const cover = page.locator('.lead .original');
  let before;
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
    await expect(cover).toHaveAttribute('data-loading', 'true');
    await expect(cover.locator('img')).toHaveAttribute('loading', 'lazy');
    await expect(cover.locator('img')).toHaveCSS('opacity', '0');
    await expect(page.locator('.lead .illustration')).toHaveCount(0);
    const photo = galleryCover(issue.stories[0].html);
    await expect(cover.locator('img')).toHaveAttribute('src', photo.src);
    await expect(cover.locator('img')).toHaveCSS(
      'object-fit',
      photo.contain ? 'contain' : 'cover',
    );
    before = await cover.boundingBox();
    await expect(page.locator('.lead .story-summary')).toBeVisible();
  } finally {
    release();
  }
  await expect(cover).not.toHaveAttribute('data-loading', 'true');
  await expect(cover.locator('img')).toHaveCSS('opacity', '1');
  expect((await cover.boundingBox()).height).toBeCloseTo(before.height, 1);
  await noOverflow(page);
});

test('decorative covers stay stable across page loads and never appear in the reader', async ({
  page,
}) => {
  const issue = issues.find((item) => Object.keys(item.illustrations).length);
  test.skip(!issue, 'No illustrated issue');
  const [id, name] = Object.entries(issue.illustrations)[0];
  const card = page.locator('[id="' + id + '"]');
  const art = card.locator('.illustration');
  const url = 'briefings/' + issue.briefingDate + '/';
  await page.goto(issue === latest ? './' : url);
  for (const visit of [() => page.reload(), () => page.goto(url)]) {
    await card.scrollIntoViewIfNeeded();
    await expect(art.locator('img')).toHaveAttribute('loading', 'lazy');
    await expect(art.locator('img')).toHaveAttribute('alt', '');
    await expect(art.locator('img')).toHaveAttribute(
      'src',
      new RegExp('/images/editorial/' + name + '[.]webp$'),
    );
    await expect(art.locator('img')).toHaveCSS('opacity', '1');
    await visit();
  }
  await expect(art.locator('img')).toHaveAttribute(
    'src',
    new RegExp('/images/editorial/' + name + '[.]webp$'),
  );
  await page.goto('read/' + issue.briefingDate + '/' + id + '/');
  await expect(page.locator('.reader-article h1')).toBeVisible();
  await expect(
    page.locator('.illustration, img[src*="/images/editorial/"]'),
  ).toHaveCount(0);
});

test('a failed gallery cover collapses to text without trying decoration', async ({
  page,
}) => {
  const issue = issues.find(
    (item) =>
      galleryCover(item.stories[0].html) && !item.stories[0].image?.available,
  );
  test.skip(!issue, 'No eligible gallery cover');
  await page.route('https://**/*', (route) =>
    route.request().resourceType() === 'image'
      ? route.abort()
      : route.continue(),
  );
  await page.goto('briefings/' + issue.briefingDate + '/');
  await expect(page.locator('.lead .save-button')).toBeEnabled();
  await expect(page.locator('.lead .story-art')).toHaveCount(0);
  await expect(page.locator('.lead')).toHaveCSS('display', 'block');
  await expect(page.locator('.lead .story-summary')).toBeVisible();
  await noOverflow(page);
});
