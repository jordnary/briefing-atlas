'use client';

import { useMemo, useState } from 'react';
import type { Story } from '@/lib/content';
import { galleryParts } from '@/lib/gallery-content.mjs';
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
    .replace(/^:::gallery\r?\n[\s\S]*?\r?\n:::\s*$/gm, '')
    .replace(/^配图归档说明[：:][^\n]*$/gm, '')
    .trim()
    .replace(/^#{1,6}[^\n]*\n/, '')
    .split(/\n#{1,6} /)[0];
  const prose = readingText(opening);
  const sentences = prose.match(/[^。！？]+[。！？]/g) || [];
  const short = sentences
    .slice(0, 3)
    .map((s: string) => s.trim())
    .find(
      (s: string) =>
        s.length >= 15 && s.length <= 58 && !/^[”’」]|^[-*]/.test(s),
    );
  if (short) return short;
  if (/^配图归档说明[：:]/.test(story.summary))
    return sentences[0] || prose.slice(0, 150);
  return story.summary.replace(/^发生了什么\s*/, '');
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

export function sectionName(story: Story) {
  const subject = subjects.find((item) => item.match.test(story.title))?.kind;
  if (subject === 'policy') return '政策与监管';
  if (subject === 'mobile') return '移动技术';
  if (subject === 'business') return '商业与市场';
  return story.tags[0];
}

// Prefer an existing editorial photo over an illustration on an issue page.
// Leave charts and screenshots uncropped in the original article gallery.
function galleryCover(html?: string) {
  if (!html?.includes('data-gallery=')) return;
  return galleryParts(html)
    .flatMap((part) => ('images' in part ? part.images : []))
    .find(
      (item) =>
        !/(?:截图|图表|图解|标志|结构图|示意图|logo|diagram)/i.test(item.alt),
    );
}

export function Artwork({
  image,
  gallery,
  kind,
  priority = false,
}: {
  image?: Story['image'];
  gallery?: string;
  kind?: Illustration;
  priority?: boolean;
}) {
  const photo = useMemo(
    () =>
      image?.available
        ? { src: href('/' + image.path), alt: image.alt }
        : galleryCover(gallery),
    [image, gallery],
  );

  // Remote galleries can respond slowly. Keep the illustration or text
  // layout in place until the browser actually has pixels to show.
  const [loadedPhoto, setLoadedPhoto] = useState('');
  const [illustrationFailed, setIllustrationFailed] = useState(false);
  const ready = photo && loadedPhoto === photo.src;
  const illustration = kind && !illustrationFailed && !ready;
  if (!photo && !illustration) return null;
  return (
    <div
      className={
        ready
          ? 'story-art original'
          : illustration
            ? 'story-art ' + kind
            : 'cover-pending'
      }
    >
      {photo && (
        <img
          key={photo.src}
          src={photo.src}
          alt={photo.alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          fetchPriority={priority ? 'high' : 'auto'}
          data-loading={!ready || undefined}
          ref={(node) => {
            if (node?.complete && node.naturalWidth) setLoadedPhoto(photo.src);
          }}
          onLoad={() => setLoadedPhoto(photo.src)}
        />
      )}
      {illustration && (
        <img
          src={href('/images/editorial.webp')}
          alt=""
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          ref={(node) => {
            if (node?.complete && !node.naturalWidth)
              setIllustrationFailed(true);
          }}
          onError={() => setIllustrationFailed(true)}
        />
      )}
    </div>
  );
}
