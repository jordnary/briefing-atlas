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

const statusLayout = (container) =>
  container
    .locator('[data-slot="empty-icon"], .empty-title')
    .evaluateAll((items) =>
      items.map((item) => {
        const { x, y, width, height } = item.getBoundingClientRect();
        return { centerX: Math.round(x + width / 2), y, height };
      }),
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
      for (const animation of container.getAnimations({ subtree: true })) {
        if (animation.effect.getTiming().iterations !== Infinity)
          animation.finish();
      }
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
    let loadingLayout;
    try {
      await header.getByRole('link', { name: label }).click();
      const loading = page.locator('.loading-text');
      await expect(loading).toBeVisible();
      await expect(loading).toHaveText('正在加载简报');
      await expect(loading.locator('.loading-message')).toHaveCSS(
        'font-size',
        '18px',
      );
      await expect(loading.locator('svg')).toHaveCSS('width', '32px');
      expect(
        await loading.evaluate(
          (el) => el.getAnimations({ subtree: true }).length,
        ),
      ).toBe(0);
      await page.evaluate(() => document.fonts.ready);
      expect(await header.boundingBox()).toEqual(initialHeader);
      pending = await controls(page);
      placeholder = await loading.boundingBox();
      loadingLayout = await statusLayout(loading);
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
      const empty = page.locator('.empty-state');
      await expect(empty.locator('.empty-title')).toHaveText(
        '还没有收藏的内容',
      );
      expect(await empty.boundingBox()).toEqual(placeholder);
      expect(await statusLayout(empty)).toEqual(loadingLayout);
    }
  }
});

test('the loading star rotates above the message and dots rise in sequence', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const gate = Promise.withResolvers();
  await page.route('**/search-index.json', async (route) => {
    await gate.promise;
    await route.continue();
  });
  try {
    await page.goto('search/');
    const loading = page
      .getByRole('status')
      .filter({ hasText: '正在加载简报' });
    const star = loading.locator('svg');
    await expect(star).toHaveCSS('animation-duration', '8s');
    const mark = await star.boundingBox();
    const message = await loading.locator('.loading-message').boundingBox();
    expect(mark.y + mark.height).toBeLessThan(message.y);
    const dots = loading.locator('.loading-dots i');
    await expect(dots.first()).toHaveCSS('animation-duration', '1.6s');
    expect(
      await dots.evaluateAll((items) =>
        items.map((dot) => getComputedStyle(dot).animationDelay),
      ),
    ).toEqual(['-0.4s', '-0.2s', '0s']);
  } finally {
    gate.resolve();
  }
  await expect(page.locator('.loading-text')).toHaveCount(0);
});
