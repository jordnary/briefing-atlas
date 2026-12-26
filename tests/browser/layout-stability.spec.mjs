import { test, expect } from '@playwright/test';

test.use({
  // Exercise classic desktop scrollbars even in headless Chromium.
  launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] },
  reducedMotion: 'reduce',
});

const controls = (page) =>
  page
    .locator(
      '.page-heading, .search-field, .search-results-heading, .search-result-tools',
    )
    .evaluateAll((elements) =>
      elements.map((element) => element.getBoundingClientRect().toJSON()),
    );

test('search borders stay aligned during the heading animation', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('./');
  await expect(page.locator('.lead .save-button')).toBeEnabled();
  await page.addStyleTag({
    content: `
      .briefing-page-enter, .page-heading {
        animation-play-state: paused !important;
        animation-delay: -130ms !important;
      }
    `,
  });
  for (const label of ['探索主题', '我的收藏']) {
    await page.locator('.site-header nav').getByText(label).click();
    await expect(page.locator('.page-heading h1')).toHaveText(label);
    await page.evaluate(() => document.fonts.ready);
    const before = await controls(page);
    await page.locator('.briefing-page-enter').evaluate((container) => {
      for (const animation of container.getAnimations({ subtree: true }))
        animation.finish();
    });
    const after = await controls(page);
    expect(before[0].y).toBeGreaterThan(after[0].y);
    expect(before.slice(1)).toEqual(after.slice(1));
  }
});

test('navigation and search controls stay put while the index loads', async ({
  page,
  isMobile,
}) => {
  await page.setViewportSize(
    isMobile ? { width: 320, height: 844 } : { width: 1280, height: 1024 },
  );
  await page.goto('./');
  await expect(page.locator('.lead .save-button')).toBeEnabled();
  const header = page.locator('.site-header');
  const initialHeader = await header.boundingBox();
  const footer = page.locator('.site-footer');
  let searchField;
  for (const label of ['探索主题', '我的收藏']) {
    const gate = Promise.withResolvers();
    await page.route(
      '**/search-index.json',
      async (route) => {
        await gate.promise;
        await route.continue();
      },
      { times: 1 },
    );
    let pending;
    let placeholder;
    try {
      await header.getByRole('link', { name: label }).click();
      await expect(page.locator('.loading-text')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(await header.boundingBox()).toEqual(initialHeader);
      pending = await controls(page);
      placeholder = await page.locator('.loading-text').boundingBox();
      await expect(footer).toBeHidden();
    } finally {
      gate.resolve();
    }
    await expect(page.locator('.loading-text')).toHaveCount(0);
    await expect(footer).toBeVisible();
    expect(await header.boundingBox()).toEqual(initialHeader);
    expect(await controls(page)).toEqual(pending);
    if (label === '探索主题') {
      await expect(page.locator('.result').first()).toBeVisible();
      searchField = await page.locator('.search-field').boundingBox();
    } else {
      expect(await page.locator('.search-field').boundingBox()).toEqual(
        searchField,
      );
      expect(await page.locator('.empty-state').boundingBox()).toEqual(
        placeholder,
      );
    }
  }
});
