import { test, expect } from '@playwright/test';
import { renderMarkdown } from '../../scripts/render-markdown.mjs';

const row = (id, title, body = '', extra = {}) => ({
  id,
  title,
  body,
  summary: '简报内容摘要',
  html: '<p>Article body</p>',
  briefingDate: '2026-09-08',
  briefingTitle: '本期简报',
  briefingIntro: '',
  briefingOutro: '',
  tags: ['AI 与大模型'],
  entities: ['OpenAI'],
  sources: [],
  verificationStatus: 'pending',
  verificationNote: '待核验',
  eventDate: null,
  ...extra,
});
const rows = [
  row('title-match', 'Agent 安全', 'incident report', {
    briefingDate: '2026-09-07',
  }),
  row('body-match', '工具实践', 'Agent '.repeat(80)),
  row('game-match', '游戏开发', 'Unity', {
    entities: ['Microsoft'],
    tags: ['开发工具'],
  }),
  ...Array.from({ length: 42 }, (_, i) =>
    row(`filler-${i}`, `普通内容 ${i}`, '其他主题'),
  ),
];
const cards = (page) => page.locator('.story-card');
const pagination = (page) => page.getByRole('navigation', { name: '结果分页' });
const currentPage = (page) => pagination(page).locator('[aria-current="page"]');
const input = (page) => page.getByRole('searchbox', { name: '搜索简报内容' });
const status = (page) =>
  page.locator('.search-results-heading [role="status"]');
async function fixture(page, route = 'search/') {
  await page.route('**/search-index.json', (request) =>
    request.fulfill({ json: rows }),
  );
  await page.goto(route);
  await expect(status(page)).toHaveText('45 条');
}
async function advanced(page) {
  if ((await page.locator('.search-advanced').getAttribute('open')) === null)
    await page.locator('.search-advanced > summary').click();
}
async function expectSearchInView(page) {
  await expect(input(page)).toBeFocused();
  await expect(input(page)).toBeInViewport({ ratio: 1 });
  await expect
    .poll(() =>
      page.locator('.search-field').evaluate((field) => {
        const header = document.querySelector('.site-header');
        return (
          getComputedStyle(header).position !== 'sticky' ||
          field.getBoundingClientRect().top >=
            header.getBoundingClientRect().bottom + 16
        );
      }),
    )
    .toBe(true);
}
test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => {
    throw error;
  });
});

test('search and bookmarks use article photos without decorative fallbacks', async ({
  page,
}) => {
  const gallery = (file) =>
    renderMarkdown(
      `:::gallery\n![界面截图](https://example.org/ui.jpg)\n\n![现场照片](https://example.org/${file})\n:::`,
    );
  const stories = [
    row('photo', '同伴系统', '', { html: gallery('scene.jpg') }),
    row('broken', 'Cloud Agents', '', { html: gallery('broken.jpg') }),
    row('text', '手机发布会'),
    row('chart', '模型报告', '', {
      html: renderMarkdown(
        ':::gallery\n![图表](https://example.org/scene.jpg)\n:::',
      ),
    }),
  ];
  await page.route('**/search-index.json', (route) =>
    route.fulfill({ json: stories }),
  );
  await page.route('https://example.org/**', (route) =>
    route.request().url().endsWith('/scene.jpg')
      ? route.fulfill({
          contentType: 'image/svg+xml',
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"/>',
        })
      : route.abort(),
  );

  for (const path of ['search/', 'bookmarks/']) {
    await page.goto(path);
    await expect(cards(page)).toHaveCount(stories.length);
    const photo = page.locator('#photo .story-art.original img');
    await expect(photo).toHaveAttribute('src', 'https://example.org/scene.jpg');
    await expect(photo).toHaveAttribute('loading', 'lazy');
    await expect(photo).toHaveAttribute('referrerpolicy', 'no-referrer');
    await expect(page.locator('.result .illustration')).toHaveCount(0);
    await expect(page.locator('#chart .original img')).toHaveAttribute(
      'src',
      'https://example.org/scene.jpg',
    );
    await expect(page.locator('#chart .original img')).toHaveCSS(
      'object-fit',
      'contain',
    );
    await page.locator('#broken').scrollIntoViewIfNeeded();
    await expect(page.locator('#broken .story-art')).toHaveCount(0);
    for (const id of ['broken', 'text']) {
      await expect(page.locator(`#${id}`)).toHaveCSS('display', 'block');
      await expect(page.locator(`#${id} h3`)).toBeVisible();
    }
    if (path === 'search/') {
      for (const button of await cards(page).locator('.save-button').all())
        await button.click();
    }
  }
});

test('new results enter in order once, with stationary dividers', async ({
  page,
  isMobile,
}) => {
  await page.setViewportSize({ width: isMobile ? 390 : 1280, height: 1400 });
  const gate = Promise.withResolvers();
  await page.route('**/search-index.json', async (route) => {
    await gate.promise;
    await route.fulfill({ json: rows });
  });
  await page.goto('search/');
  await page.addStyleTag({
    content: '.result * { animation-play-state: paused !important; }',
  });
  gate.resolve();
  const first = cards(page).first();
  const last = cards(page).last();
  await expect(cards(page).nth(2)).toHaveAttribute('data-entry', 'visible');
  const content = cards(page).locator(isMobile ? 'h3' : '.story-content');
  const delays = await content.evaluateAll((elements) =>
    elements.slice(0, 3).map((element) => {
      const [animation] = element.getAnimations();
      return animation.effect.getTiming().delay;
    }),
  );
  expect(delays[1]).toBeGreaterThan(delays[0]);
  expect(delays[2]).toBeGreaterThan(delays[1]);
  const box = await first.boundingBox();
  await first.evaluate((row) => {
    for (const animation of row.getAnimations({ subtree: true }))
      animation.finish();
  });
  await expect(first).not.toHaveAttribute('data-entry');
  expect(await first.boundingBox()).toEqual(box);
  await first.getByRole('button', { name: '收藏新闻' }).click();
  await first.getByRole('button', { name: '展开预览' }).click();
  await expect(first).not.toHaveAttribute('data-entry');
  await expect(last).toHaveAttribute('data-entry', 'pending');
  await last.scrollIntoViewIfNeeded();
  await expect(last).toHaveAttribute('data-entry', 'visible');
  await first.scrollIntoViewIfNeeded();
  await expect(first).not.toHaveAttribute('data-entry');
});

test('reduced motion exposes all results immediately', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await fixture(page);
  await expect(page.locator('.result[data-entry]')).toHaveCount(0);
  await expect(cards(page).last()).toHaveCSS('opacity', '1');
  await expect(cards(page).first().locator('h3')).toHaveCSS(
    'animation-name',
    'none',
  );
});

test('header search navigation reveals the field after scrolling', async ({
  page,
}) => {
  await page.route('**/search-index.json', (request) =>
    request.fulfill({ json: rows }),
  );
  await page.goto('./');
  await page.getByRole('link', { name: '打开搜索页', exact: true }).waitFor();
  await page.evaluate(() => window.scrollTo(0, 900));
  await page.getByRole('link', { name: '打开搜索页', exact: true }).click();
  await expect(page).toHaveURL(/\/search\/#atlas-search-input$/);
  await expect(status(page)).toHaveText('45 条');
  await expectSearchInView(page);
});

test('Control+k reveals the search field after scrolling', async ({ page }) => {
  await fixture(page);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.keyboard.press('Control+k');
  await expectSearchInView(page);
});

test('production index searches titles and links to the real reader', async ({
  page,
}) => {
  await page.goto('search/');
  await expect(cards(page).first()).toBeVisible();
  await input(page).fill('title:OpenAI');
  await expect(cards(page).first().locator('h3 mark')).toHaveText('OpenAI');
  const link = cards(page).first().getByRole('link', { name: '阅读全文' });
  await expect(link).toHaveAttribute('href', /\/read\/\d{4}-\d{2}-\d{2}\//);
  await link.click();
  await expect(page.locator('#reader-body')).toBeVisible();
});

test('Boolean expressions, errors, field highlighting and empty results', async ({
  page,
}) => {
  await fixture(page);
  await input(page).fill('title:(Agent OR 游戏) -body:Unity');
  await expect(status(page)).toHaveText('1 条');
  await expect(cards(page).first()).toHaveAttribute('id', 'title-match');
  await expect(cards(page).locator('mark')).toHaveText('Agent');
  await input(page).fill('body:"incident report"');
  await expect(cards(page).locator('h3 mark')).toHaveCount(0);
  await expect(cards(page).locator('.search-excerpt mark')).toHaveText(
    'incident report',
  );
  await input(page).fill('Agent OR');
  await expect(page.locator('#search-errors')).toBeVisible();
  await expect(cards(page)).toHaveCount(0);
  await expect(input(page)).toHaveAttribute('aria-invalid', 'true');
  await input(page).fill('nosuchkeyword');
  await expect(
    page.getByText('没有找到符合条件的内容', { exact: true }),
  ).toBeVisible();
  await expect(page.locator('#search-errors')).toHaveCount(0);
});

test('weights reverse rank, persist after reload and date sorting overrides score', async ({
  page,
}) => {
  await fixture(page);
  await input(page).fill('Agent');
  await expect(cards(page).first()).toHaveAttribute('id', 'title-match');
  await advanced(page);
  await page.getByRole('button', { name: '正文优先', exact: true }).click();
  await expect(cards(page).first()).toHaveAttribute('id', 'body-match');
  await expect(page).toHaveURL(/w_body=8/);
  await page.reload();
  await expect(cards(page).first()).toHaveAttribute('id', 'body-match');
  await advanced(page);
  await expect(
    page.getByRole('slider', { name: '正文搜索权重', exact: true }),
  ).toHaveValue('8');
  await page.getByRole('combobox', { name: '排序方式' }).selectOption('oldest');
  await expect(cards(page).first()).toHaveAttribute('id', 'title-match');
  await page.getByRole('button', { name: '标题优先 · 默认' }).click();
  await expect(page.getByRole('combobox', { name: '排序方式' })).toHaveValue(
    'relevance',
  );
  await expect(
    page.getByRole('slider', { name: '标题搜索权重', exact: true }),
  ).toHaveValue('8');
});

test('submitted history and copied links restore query, scope and weights', async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (value) => {
          window.copiedSearch = value;
        },
      },
    }),
  );
  await fixture(page);
  await input(page).fill('Agent');
  await page.getByRole('button', { name: '搜索', exact: true }).click();
  await expect(status(page)).toHaveText('2 条');
  await input(page).fill('游戏');
  await page.getByRole('button', { name: '搜索', exact: true }).click();
  await expect(status(page)).toHaveText('1 条');
  await page.goBack();
  await expect(input(page)).toHaveValue('Agent');
  await expect(status(page)).toHaveText('2 条');
  await page.goForward();
  await expect(input(page)).toHaveValue('游戏');
  await advanced(page);
  await page.getByRole('combobox', { name: '搜索范围' }).selectOption('title');
  await page.getByRole('button', { name: '正文优先', exact: true }).click();
  await page.getByRole('button', { name: '复制搜索链接', exact: true }).click();
  const copied = await page.evaluate(() => window.copiedSearch);
  expect(new URL(copied).searchParams.get('scope')).toBe('title');
  expect(new URL(copied).searchParams.get('w_body')).toBe('8');
  await page.goto(copied);
  await expect(input(page)).toHaveValue('游戏');
  await expect(status(page)).toHaveText('1 条');
});

test('pagination resets with filters and reading/bookmark records keep working', async ({
  page,
}) => {
  await fixture(page);
  await expect(cards(page)).toHaveCount(20);
  await expect(
    pagination(page).getByRole('button', { name: '上一页' }),
  ).toBeDisabled();
  await pagination(page).getByRole('button', { name: '第 2 页' }).click();
  await expect(currentPage(page)).toHaveText('2');
  await expect(cards(page)).toHaveCount(20);
  await cards(page)
    .first()
    .getByRole('button', { name: '标记为已读', exact: true })
    .click();
  await advanced(page);
  await page.getByRole('combobox', { name: '阅读状态' }).selectOption('unread');
  await expect(status(page)).toHaveText('44 条');
  await expect(cards(page)).toHaveCount(20);
  await expect(currentPage(page)).toHaveText('1');
  await expect(page).not.toHaveURL(/page=/);
  const saved = cards(page).first();
  const savedTitle = await saved.locator('h3').innerText();
  const savedId = await saved.getAttribute('id');
  await saved.getByRole('button', { name: '收藏新闻', exact: true }).click();
  await page
    .getByRole('navigation', { name: '主导航' })
    .getByRole('link', { name: '我的收藏' })
    .click();
  await expect(status(page)).toHaveText('1 条');
  await expect(cards(page)).toHaveCount(1);
  await expect(pagination(page)).toHaveCount(0);
  await input(page).fill(`title:"${savedTitle}" OR title:游戏`);
  await expect(cards(page).locator('h3 mark').first()).toBeVisible();
  await expect(cards(page)).toHaveAttribute('id', savedId);
});

test('arrows replace rows and page links survive history, sharing and reload', async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (url) => {
          window.copiedSearch = url;
        },
      },
    }),
  );
  await fixture(page);
  const ids = () =>
    cards(page).evaluateAll((items) => items.map((item) => item.id));
  const first = await ids();
  const next = pagination(page).getByRole('button', { name: '下一页' });
  await next.click();
  await expect(currentPage(page)).toHaveText('2');
  await expect(page).toHaveURL(/\?page=2$/);
  await expect(page.locator('.search-results-heading h2')).toBeFocused();
  await expect(cards(page).first()).toBeInViewport();
  const second = await ids();
  await next.click();
  await expect(next).toBeDisabled();
  await expect(cards(page)).toHaveCount(5);
  expect(new Set([...first, ...second, ...(await ids())]).size).toBe(
    rows.length,
  );
  await page.goBack();
  await expect(currentPage(page)).toHaveText('2');
  expect(await ids()).toEqual(second);
  await page.goForward();
  await expect(currentPage(page)).toHaveText('3');
  await pagination(page).getByRole('button', { name: '上一页' }).click();
  await page.getByRole('button', { name: '复制搜索链接' }).click();
  expect(await page.evaluate(() => window.copiedSearch)).toBe(page.url());
  await page.reload();
  await expect(currentPage(page)).toHaveText('2');
  expect(await ids()).toEqual(second);
  await page.getByRole('combobox', { name: '排序方式' }).selectOption('oldest');
  await expect(currentPage(page)).toHaveText('1');
  await expect(page).toHaveURL(/\?sort=oldest$/);
  await input(page).fill('Unity');
  await expect(pagination(page)).toHaveCount(0);
});

test('long result sets keep the first, current and last page in a single row', async ({
  page,
  isMobile,
}) => {
  const articles = Array.from({ length: 460 }, (_, i) =>
    row(`story-${i}`, `简报 ${i}`),
  );
  await page.route('**/search-index.json', (route) =>
    route.fulfill({ json: articles }),
  );
  await page.goto('search/?page=8');
  await expect(currentPage(page)).toHaveText('8');
  const items = pagination(page).locator('> *');
  await expect(items).toHaveText(
    isMobile
      ? ['', '1', '…', '8', '…', '23', '']
      : ['', '1', '…', '7', '8', '9', '…', '23', ''],
  );
  await page.setViewportSize({ width: 320, height: 844 });
  await expect(items).toHaveCount(7);
  expect(
    await pagination(page).evaluate(
      (nav) => nav.scrollWidth <= nav.clientWidth,
    ),
  ).toBe(true);
  await pagination(page).getByRole('button', { name: '第 23 页' }).click();
  await expect(items).toHaveText(['', '1', '…', '21', '22', '23', '']);
  await expect(cards(page)).toHaveCount(20);
  await pagination(page).getByRole('button', { name: '第 1 页' }).click();
  await expect(page).toHaveURL(/\/search\/$/);
  await expect(items).toHaveText(['', '1', '2', '3', '…', '23', '']);
});

test('bookmarks clamp an oversized page and return to the previous page when emptied', async ({
  page,
}) => {
  await page.addInitScript(
    (ids) => {
      localStorage.setItem(
        'briefing-atlas:reading:v1',
        JSON.stringify({
          version: 1,
          bookmarks: ids,
          read: [],
          theme: 'system',
          fontSize: 16,
          view: 'summary',
          lastRead: null,
        }),
      );
    },
    rows.slice(0, 21).map((item) => item.id),
  );
  await page.route('**/search-index.json', (route) =>
    route.fulfill({ json: rows }),
  );
  await page.goto('bookmarks/?page=999');
  await expect(currentPage(page)).toHaveText('2');
  await expect(page).toHaveURL(/\?page=2$/);
  await expect(cards(page)).toHaveCount(1);
  await cards(page).getByRole('button', { name: '取消收藏' }).click();
  await expect(cards(page)).toHaveCount(20);
  await expect(pagination(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/bookmarks\/$/);
});

test('IME composition stays intact and keyboard search shortcut keeps current query', async ({
  page,
}) => {
  await fixture(page);
  await input(page).dispatchEvent('compositionstart');
  await input(page).fill('Agent');
  await expect(status(page)).toHaveText('45 条');
  await input(page).dispatchEvent('compositionend', { data: 'Agent' });
  await expect(status(page)).toHaveText('2 条');
  await page.keyboard.press('Control+k');
  await expect(input(page)).toBeFocused();
  await expect(input(page)).toHaveValue('Agent');
  await page.keyboard.press('Escape');
  await expect(input(page)).toHaveValue('');
  await expect(status(page)).toHaveText('45 条');
});

test('invalid index payload recovers through retry', async ({ page }) => {
  let attempts = 0;
  await page.route('**/search-index.json', (request) =>
    request.fulfill({ json: ++attempts === 1 ? [{ id: 'broken' }] : rows }),
  );
  await page.goto('search/');
  await expect(
    page.getByText('暂时无法加载内容', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: '重新加载', exact: true }).click();
  await expect(status(page)).toHaveText('45 条');
  await expect(cards(page)).toHaveCount(20);
});

test('filter chips, inclusive dates and any-keyword search compose correctly', async ({
  page,
}) => {
  await fixture(page);
  await page.getByRole('button', { name: '开发工具', exact: true }).click();
  await expect(status(page)).toHaveText('1 条');
  await advanced(page);
  await page
    .getByRole('combobox', { name: '公司或机构' })
    .selectOption('OpenAI');
  await expect(status(page)).toHaveText('0 条');
  await page
    .getByRole('button', { name: '移除筛选：OpenAI', exact: true })
    .click();
  await expect(status(page)).toHaveText('1 条');
  await page.getByLabel('开始日期', { exact: true }).fill('2026-09-09');
  await page.getByLabel('结束日期', { exact: true }).fill('2026-09-08');
  await expect(page.locator('#search-errors')).toContainText(
    '开始日期不能晚于结束日期',
  );
  await expect(cards(page)).toHaveCount(0);
  await page.getByLabel('开始日期', { exact: true }).fill('2026-09-08');
  await expect(status(page)).toHaveText('1 条');
  await page.getByRole('button', { name: '重置搜索', exact: true }).click();
  await advanced(page);
  await page.getByRole('combobox', { name: '搜索范围' }).selectOption('body');
  await input(page).fill('Agent Unity');
  await expect(status(page)).toHaveText('0 条');
  await page
    .getByRole('combobox', { name: '关键词匹配方式' })
    .selectOption('any');
  await expect(status(page)).toHaveText('2 条');
  await expect(page).toHaveURL(/match=any/);
});

test('advanced controls and results fit narrow screens in both themes', async ({
  page,
}) => {
  await fixture(page);
  await advanced(page);
  await input(page).fill('title:Agent OR body:Agent');
  await expect(status(page)).toHaveText('2 条');
  for (const width of [390, 320, 640]) {
    await page.setViewportSize({ width, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
  await page.getByRole('button', { name: '切换深色模式', exact: true }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await expect(
    page.getByRole('slider', { name: '正文搜索权重', exact: true }),
  ).toBeVisible();
});
