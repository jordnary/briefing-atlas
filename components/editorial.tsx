'use client';

import { useState } from 'react';
import type { Story } from '@/lib/content';
import { href } from '@/lib/paths';
import { readingText } from '@/lib/domain.mjs';

export function Masthead() {
  return (
    <span className="masthead">
      <strong>B</strong>RIEFING <strong>A</strong>TLAS
    </span>
  );
}

export function editionDate(date: string) {
  const [year, month, day] = date.split('-');
  return date ? `${year}年${Number(month)}月${Number(day)}日` : '选择日期';
}

// Only quote complete sentences from the opening section of an auto-excerpt.
export function standfirst(story: Story) {
  if (story.summaryKind !== 'excerpt') return story.summary;
  const opening = story.body
    .trim()
    .replace(/^#{1,6}[^\n]*\n/, '')
    .split(/\n#{1,6} /)[0];
  const sentences = readingText(opening).match(/[^。！？]+[。！？]/g) || [];
  const short = sentences
    .slice(0, 3)
    .map((s: string) => s.trim())
    .find(
      (s: string) =>
        s.length >= 15 && s.length <= 58 && !/^[”’」]|^[-*]/.test(s),
    );
  return short || story.summary.replace(/^发生了什么\s*/, '');
}

// These are decorative illustrations, never reported photographs. Match the
// headline only, so a passing reference in a source cannot select the cover.
const subjects = [
  {
    kind: 'policy',
    match: /特朗普|美国.*(?:政策|监管|政府|国会|法案)|参议院|白宫|众议院/,
  },
  { kind: 'mobile', match: /\biOS\b|iPhone|Android|手机|移动设备/i },
  {
    kind: 'business',
    match:
      /大会|峰会|开发者日|Dreamforce|企业软件|科技公司|融资|收购|IPO|营收/i,
  },
  {
    kind: 'systems',
    match:
      /系统|服务器|算力|芯片|数据中心|模型|机器学习|编程|软件|智能体|代码|GPT|OpenAI|Anthropic|Claude|Gemini|Agent|NVIDIA|\bAI\b/i,
  },
] as const;
export type Illustration = (typeof subjects)[number]['kind'];
export function selectArtwork(stories: Pick<Story, 'title' | 'image'>[]) {
  const used = new Set<Illustration>();
  return stories.map(({ title, image }) => {
    if (image?.available) return;
    const kind = subjects.find((subject) => subject.match.test(title))?.kind;
    if (!kind || used.has(kind)) return;
    used.add(kind);
    return kind;
  });
}

export function Artwork({
  image,
  kind,
  priority = false,
}: {
  image?: Story['image'];
  kind?: Illustration;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState('');
  const src = image?.available
    ? href('/' + image.path)
    : kind
      ? href('/images/editorial.webp')
      : '';
  if (!src || failed === src) return null;
  return (
    <div className={`story-art ${image?.available ? 'original' : kind}`}>
      <img
        src={src}
        alt={image?.available ? image.alt : ''}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        ref={(node) => {
          if (node?.complete && !node.naturalWidth) setFailed(src);
        }}
        onError={() => setFailed(src)}
      />
    </div>
  );
}
