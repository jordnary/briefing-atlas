import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assignIllustrations, themes } from '../scripts/edition-art.mjs';
import { renderMarkdown } from '../scripts/render-markdown.mjs';

const issue = (briefingDate, ...stories) => ({
  briefingDate,
  stories: stories.map((story, index) => ({
    id: briefingDate + '-' + index,
    title: '模型发布',
    ...story,
  })),
});

test('every theme has multiple distinct WebP illustrations', async () => {
  const assets = new Set();
  for (const { art } of themes) {
    assert.ok(Object.keys(art).length >= 2);
    for (const name of Object.keys(art)) {
      const file = await readFile(`public/images/editorial/${name}.webp`);
      assert.equal(file.toString('ascii', 8, 12), 'WEBP');
      assert.ok(!assets.has(file.toString('base64')));
      assets.add(file.toString('base64'));
    }
  }
});

test('originals reserve no artwork and decoration stays outside article data', () => {
  const gallery = (alt) =>
    renderMarkdown(`:::gallery\n![${alt}](images/sample.webp)\n:::`);
  const charts = gallery('费率表') + gallery('截图');
  const edition = issue(
    '01',
    { image: { available: true } },
    { html: charts + gallery('新闻照片') },
    { html: charts, title: '模型推理' },
    { image: { available: false } },
    { title: '其他消息', summary: '配图归档说明：游戏截图缺失' },
  );
  const original = structuredClone(edition.stories);
  assignIllustrations([edition]);
  assert.deepEqual(edition.stories, original);
  assert.deepEqual(Object.keys(edition.illustrations), ['01-2', '01-3']);
  assert.equal(edition.illustrations['01-2'], 'head');
});

test('specific headlines outrank broad tags and summary references', () => {
  const edition = issue(
    '01',
    { title: 'DeepSeek 支持搜图', tags: ['AI 与大模型'] },
    { title: 'AI 监管新规', summary: '手机' },
    { title: '神经网络', summary: '编译器' },
    { title: '即将发布', tags: ['开发工具'] },
    { title: '新消息', summary: '企业融资' },
    { title: '手机应用' },
    { title: 'GPU 供应' },
    { title: '量子计算' },
    { title: '游戏登陆掌机' },
  );
  assignIllustrations([edition]);
  const names = Object.values(edition.illustrations);
  assert.match(names[3], /^(terminal|typewriter|tools)$/);
  assert.deepEqual(
    names.filter((_, i) => i !== 3),
    [
      'magnifier',
      'scales',
      'nodes',
      'coins',
      'mobile',
      'chip',
      'atom',
      'handheld',
    ],
  );
});

test('allocation skips adjacent issues, handles exhaustion and is stable on rebuild and publication', () => {
  const first = issue('01', {}, {});
  const second = issue('03', {}, {});
  const third = issue('06', {}, {}, {});
  assignIllustrations([second, first]);
  const before = structuredClone([first, second]);
  assignIllustrations([first, third, second]);
  assert.deepEqual([first, second], before);
  const a = Object.values(first.illustrations);
  const b = Object.values(second.illustrations);
  const c = Object.values(third.illustrations);
  assert.deepEqual([a.length, b.length, c.length], [2, 1, 2]);
  assert.equal(new Set([...a, ...b]).size, 3);
  assert.equal(new Set([...b, ...c]).size, 3);
});
