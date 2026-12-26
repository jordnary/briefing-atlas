'use client';

import { useMemo, useState } from 'react';
import type { Story } from '@/lib/content';
import { galleryCover } from '@/lib/gallery-content.mjs';
import { href } from '@/lib/paths';
import { readingText } from '@/lib/domain.mjs';

export function Masthead() {
  return (
    <span className="masthead">
      <strong>B</strong>RIEFING <strong>A</strong>TLAS
    </span>
  );
}

export function EditorialStar({ size }: { size: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="currentColor"
    >
      <path d="M50 0 66 34 100 50 66 66 50 100 34 66 0 50 34 34Z" />
    </svg>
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
] as const;

export function sectionName(story: Story) {
  const subject = subjects.find((item) => item.match.test(story.title))?.kind;
  if (subject === 'policy') return '政策与监管';
  if (subject === 'mobile') return '移动技术';
  if (subject === 'business') return '商业与市场';
  return story.tags[0];
}

export function Artwork({
  image,
  gallery,
  illustration,
  priority,
}: {
  image?: Story['image'];
  gallery?: string;
  illustration?: string;
  priority?: boolean;
}) {
  const photo = useMemo(
    () =>
      image?.available
        ? { src: href(image.path), alt: image.alt }
        : galleryCover(gallery),
    [image, gallery],
  );
  const src =
    photo?.src ??
    (illustration && href(`/images/editorial/${illustration}.webp`));
  return src ? (
    <CoverArt
      key={src}
      src={src}
      alt={photo?.alt ?? ''}
      contain={photo?.contain}
      decorative={!photo}
      priority={priority}
    />
  ) : null;
}

export function CoverArt({
  src,
  alt,
  contain,
  decorative = false,
  priority = false,
}: {
  src: string;
  alt: string;
  contain?: boolean;
  decorative?: boolean;
  priority?: boolean;
}) {
  const [status, setStatus] = useState<'pending' | 'ready' | 'failed'>(
    'pending',
  );
  if (status === 'failed') return null;
  return (
    <div
      className={`story-art ${decorative ? 'illustration' : 'original'}`}
      data-loading={status === 'pending' || undefined}
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="lazy"
        style={contain ? { objectFit: 'contain' } : undefined}
        decoding="async"
        fetchPriority={priority ? 'high' : 'auto'}
        ref={(node) => {
          // Cached images can finish before hydration attaches event handlers.
          if (node?.complete) setStatus(node.naturalWidth ? 'ready' : 'failed');
        }}
        onLoad={() => setStatus('ready')}
        onError={() => setStatus('failed')}
      />
    </div>
  );
}
