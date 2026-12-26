'use client';
import Link from 'next/link';

import './reader.css';
import {
  Artwork,
  CoverArt,
  Masthead,
  sectionName,
  selectArtwork,
  standfirst,
  type Illustration,
} from './editorial';

import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Clock3,
  Copy,
  ExternalLink,
  List,
  Minus,
  Moon,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Settings2,
  Sun,
  Type,
  X,
} from 'lucide-react';
import type { Briefing, Story } from '@/lib/content';
import { href, storyHref, storyPath } from '@/lib/paths';
import { defaultState, readingText } from '@/lib/domain.mjs';
import { readingRange, readingProgress, readingOffset } from '@/lib/reader.mjs';
import { MarkdownContent } from './markdown-content';
import { ImageGallery } from './image-gallery';
import { useReading, type ReadingState } from './reading-provider';
import { requestCompanionReaction } from '@/lib/companion-events';

type ReaderProps = {
  briefing: ReaderBriefing;
  story: Story;
  index: number;
};
export type ReaderBriefing = Pick<Briefing, 'briefingDate' | 'outro'> & {
  stories: (Pick<Story, 'id' | 'title'> & { cover?: string })[];
};

function formatDate(date: string) {
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
}

function readingMinutes(story: Story) {
  return Math.max(1, Math.ceil(readingText(story.body).length / 350));
}

function ReaderStar({ size }: { size: number }) {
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

function ReaderHeader({
  date,
  focus,
  progress,
  setFocus,
}: {
  date: string;
  focus: boolean;
  progress: number;
  setFocus: (value: boolean) => void;
}) {
  const { resolvedTheme, update } = useReading();
  return (
    <header className="reader-header">
      <Link
        prefetch={false}
        className="reader-back-link"
        href={`/briefings/${date}/`}
        aria-label="返回本期"
      >
        <ArrowLeft size={19} />
        <span>返回本期</span>
      </Link>
      <Link
        prefetch={false}
        className="reader-brand"
        href="/"
        aria-label="Briefing Atlas"
      >
        <Masthead />
      </Link>
      <div className="reader-header-actions">
        <button
          className="icon-button reader-focus-toggle"
          aria-label={focus ? '退出专注模式' : '开启专注模式'}
          data-tip={focus ? '退出专注模式' : '专注模式'}
          aria-pressed={focus}
          onClick={() => setFocus(!focus)}
        >
          {focus ? <PanelRightOpen size={18} /> : <PanelRightClose size={18} />}
        </button>
        <button
          className="icon-button"
          aria-label={
            resolvedTheme === 'dark' ? '切换浅色模式' : '切换深色模式'
          }
          data-tip={resolvedTheme === 'dark' ? '浅色模式' : '深色模式'}
          onClick={() =>
            update((current) => ({
              ...current,
              theme: document.documentElement.classList.contains('dark')
                ? 'light'
                : 'dark',
            }))
          }
        >
          {resolvedTheme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>
      <div className="reader-progress" aria-hidden="true">
        <span style={{ width: `${progress}%` }} />
      </div>
    </header>
  );
}

function ReaderActions({
  story,
  date,
  completion = false,
}: {
  story: Story;
  date: string;
  completion?: boolean;
}) {
  const { state, ready, update, notify } = useReading();
  const marked = state.bookmarks.includes(story.id);
  const read = state.read.includes(story.id);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(
        new URL(storyHref(date, story.id), location.origin).href,
      );
      notify('文章链接已复制。');
    } catch {
      notify('未能复制链接，请从地址栏复制。');
    }
  };
  return (
    <div
      className={`reader-actions ${completion ? 'reader-completion-actions' : ''}`}
      aria-label={completion ? '读后操作' : '文章操作'}
    >
      <button
        className={`reader-action-button ${marked ? 'is-active' : ''}`}
        disabled={!ready}
        aria-label={marked ? '已收藏' : '收藏'}
        data-tip={marked ? '取消收藏' : '收藏本文'}
        aria-pressed={marked}
        onClick={() => {
          update((current) => ({
            ...current,
            bookmarks: marked
              ? current.bookmarks.filter((id) => id !== story.id)
              : [...current.bookmarks, story.id],
          }));
          if (!marked) requestCompanionReaction('mission_complete');
          notify(marked ? '已取消收藏。' : '已加入我的收藏。');
        }}
      >
        <Bookmark size={16} fill={marked ? 'currentColor' : 'none'} />
        {completion && (marked ? '已收藏' : '收藏')}
      </button>
      <button
        className={`reader-action-button ${read ? 'is-active' : ''}`}
        disabled={!ready}
        aria-label={read ? '已读' : completion ? '我读完了' : '标记已读'}
        data-tip={read ? '标记为未读' : '标记为已读'}
        aria-pressed={read}
        onClick={() => {
          update((current) => ({
            ...current,
            read: read
              ? current.read.filter((id) => id !== story.id)
              : [...current.read, story.id],
          }));
          if (!read) requestCompanionReaction('complete');
        }}
      >
        <Check size={16} />
        {completion && (read ? '已读' : '我读完了')}
      </button>
      <button
        className="reader-action-button"
        onClick={copy}
        data-tip="复制链接"
        aria-label="复制链接"
      >
        <Copy size={16} />
        {completion && '复制链接'}
      </button>
    </div>
  );
}

function ReaderDock({ focus }: { focus: boolean }) {
  const dock = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = dock.current;
    if (!focus || !element) return;

    // Measure the fixed dock before transforms so the reveal area stays still.
    const track = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || event.buttons) return;
      element.toggleAttribute(
        'data-nearby',
        event.clientX >= element.offsetLeft - 12 &&
          event.clientY >= element.offsetTop - 12,
      );
    };
    const clear = () => element.removeAttribute('data-nearby');
    document.addEventListener('pointermove', track);
    document.addEventListener('pointerleave', clear);
    window.addEventListener('blur', clear);
    return () => {
      document.removeEventListener('pointermove', track);
      document.removeEventListener('pointerleave', clear);
      window.removeEventListener('blur', clear);
      clear();
    };
  }, [focus]);

  return (
    <div ref={dock} className="reader-dock" role="group" aria-label="阅读工具">
      <TypeControls />
      <ReaderSettings />
    </div>
  );
}

function TypeControls() {
  const { state, ready, update } = useReading();
  const changeSize = (amount: number) => {
    update((current) => ({
      ...current,
      reader: {
        ...current.reader,
        scale: Math.min(150, Math.max(80, current.reader.scale + amount)),
      },
    }));
  };
  return (
    <div
      className="reader-type-controls"
      role="group"
      aria-label="整篇文字缩放"
    >
      <Type size={15} aria-hidden="true" />
      <button
        className="icon-button"
        aria-label="缩小整篇文字"
        title="缩小整篇文字"
        disabled={!ready || state.reader.scale <= 80}
        onClick={() => changeSize(-5)}
      >
        <Minus size={16} />
      </button>
      <span aria-live="polite">{state.reader.scale}%</span>
      <button
        className="icon-button"
        aria-label="放大整篇文字"
        title="放大整篇文字"
        disabled={!ready || state.reader.scale >= 150}
        onClick={() => changeSize(5)}
      >
        <Plus size={16} />
      </button>
    </div>
  );
}

function SizeSetting({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="reader-size-setting">
      <div className="reader-size-label">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id}>
          {value}
          {unit}
        </output>
      </div>
      <div className="reader-size-input">
        <button
          className="icon-button small"
          aria-label={`减小${label}`}
          disabled={value <= min}
          onClick={() => onChange(Math.max(min, value - step))}
        >
          <Minus size={14} />
        </button>
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-valuetext={`${value}${unit}`}
          onChange={(event) => onChange(Number(event.currentTarget.value))}
        />
        <button
          className="icon-button small"
          aria-label={`增大${label}`}
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + step))}
        >
          <Plus size={14} />
        </button>
      </div>
    </div>
  );
}

function ReaderSettings() {
  const { state, ready, update } = useReading();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target))
        setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  const setPreference = (value: Partial<ReadingState['reader']>) =>
    update((current) => ({
      ...current,
      reader: { ...current.reader, ...value },
    }));
  return (
    <div
      className="reader-settings"
      ref={root}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        className="reader-settings-trigger"
        aria-label="排版与外观"
        aria-expanded={open}
        aria-controls="reader-settings-panel"
        disabled={!ready}
        onClick={() => setOpen(!open)}
        title="排版与外观"
      >
        <Settings2 size={18} />
        <span>阅读设置</span>
      </button>
      {open && (
        <div
          id="reader-settings-panel"
          ref={panel}
          className="reader-settings-panel"
          role="region"
          aria-label="排版与外观"
        >
          <div className="reader-settings-heading">
            <strong>阅读设置</strong>
            <button
              className="icon-button small"
              aria-label="关闭阅读设置"
              onClick={() => {
                setOpen(false);
                trigger.current?.focus();
              }}
            >
              <X size={16} />
            </button>
          </div>
          <SizeSetting
            label="整篇缩放"
            value={state.reader.scale}
            min={80}
            max={150}
            step={5}
            unit="%"
            onChange={(scale) => setPreference({ scale })}
          />
          <p className="reader-setting-hint">
            同步调整标题、摘要、正文和来源文字。
          </p>
          <SizeSetting
            label="标题大小"
            value={state.reader.titleScale}
            min={80}
            max={140}
            step={5}
            unit="%"
            onChange={(titleScale) => setPreference({ titleScale })}
          />
          <SizeSetting
            label="正文大小"
            value={state.fontSize}
            min={16}
            max={28}
            step={1}
            unit="px"
            onChange={(fontSize) =>
              update((current) => ({ ...current, fontSize }))
            }
          />
          <fieldset>
            <legend>页面色调</legend>
            <div className="reader-setting-options reader-theme-options">
              {(
                [
                  { value: 'light', label: '明亮' },
                  { value: 'paper', label: '纸色' },
                  { value: 'dark', label: '夜间' },
                  { value: 'system', label: '自动' },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  className={`theme-swatch theme-swatch-${option.value}`}
                  aria-pressed={state.theme === option.value}
                  onClick={() =>
                    update((current) => ({ ...current, theme: option.value }))
                  }
                >
                  <span aria-hidden="true">Aa</span>
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>正文字体</legend>
            <div className="reader-setting-options">
              {(
                [
                  { value: 'sans', label: '现代黑体' },
                  { value: 'serif', label: '人文宋体' },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  aria-pressed={state.reader.font === option.value}
                  onClick={() => setPreference({ font: option.value })}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>阅读宽度</legend>
            <div className="reader-setting-options">
              {(
                [
                  { value: 'standard', label: '标准' },
                  { value: 'wide', label: '宽屏' },
                  { value: 'full', label: '铺满' },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  aria-pressed={state.reader.width === option.value}
                  onClick={() => setPreference({ width: option.value })}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>段落行距</legend>
            <div className="reader-setting-options">
              {(
                [
                  { value: 'relaxed', label: '舒展' },
                  { value: 'compact', label: '紧凑' },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  aria-pressed={state.reader.spacing === option.value}
                  onClick={() => setPreference({ spacing: option.value })}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>
          <button
            className="reader-settings-reset"
            onClick={() =>
              update((current) => ({
                ...current,
                theme: defaultState.theme,
                fontSize: defaultState.fontSize,
                reader: { ...defaultState.reader } as ReadingState['reader'],
              }))
            }
          >
            恢复默认排版
          </button>
        </div>
      )}
    </div>
  );
}

function SourcePanel({ story }: { story: Story }) {
  return (
    <section
      id="reader-sources"
      className="reader-source-panel"
      aria-labelledby="source-heading"
    >
      <div className="reader-source-heading">
        <div>
          <h2 id="source-heading">来源</h2>
        </div>
      </div>
      {story.eventDate && (
        <p className="reader-event-date">事件日期：{story.eventDate}</p>
      )}
      <ul className="reader-source-list">
        {story.sources.length ? (
          story.sources.map((source) => (
            <li key={source.url}>
              <a href={source.url} target="_blank" rel="noopener noreferrer">
                <span>{source.title}</span>
                <ExternalLink size={14} />
              </a>
            </li>
          ))
        ) : (
          <li className="muted">来源尚未补全。</li>
        )}
      </ul>
    </section>
  );
}

function ReaderIndex({
  briefing,
  currentId,
  onNavigate,
}: {
  briefing: ReaderBriefing;
  currentId: string;
  onNavigate?: () => void;
}) {
  return (
    <nav className="reader-index" aria-label="本期目录">
      <div className="reader-index-title">
        <List size={16} />
        <span>本期目录</span>
      </div>
      <div className="reader-index-list">
        {briefing.stories.map((item, itemIndex) => (
          <Link
            prefetch={false}
            href={storyPath(briefing.briefingDate, item.id)}
            className={item.id === currentId ? 'active' : ''}
            aria-current={item.id === currentId ? 'page' : undefined}
            onClick={onNavigate}
            key={item.id}
          >
            <span>{String(itemIndex + 1).padStart(2, '0')}</span>
            <b>{item.title}</b>
          </Link>
        ))}
      </div>
      {briefing.outro && (
        <Link
          prefetch={false}
          className="reader-index-outro"
          href={`/briefings/${briefing.briefingDate}/#issue-outro`}
        >
          <span>尾</span>
          <b>本期结语</b>
        </Link>
      )}
    </nav>
  );
}

function StoryPreview({ src, kind }: { src?: string; kind?: Illustration }) {
  if (!src && !kind) return null;
  return (
    <div className="reader-story-preview" aria-hidden="true">
      <CoverArt photo={src ? { src, alt: '' } : undefined} kind={kind} />
    </div>
  );
}

export function Reader({ briefing, story, index }: ReaderProps) {
  const { state, ready, update } = useReading();
  const [progress, setProgress] = useState(0);
  const [resume, setResume] = useState<number | null>(null);
  const [focus, setFocus] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const mobileIndex = useRef<HTMLDetailsElement>(null);
  const savedReading = useRef(state.lastRead);
  savedReading.current = state.lastRead;
  const minutes = readingMinutes(story);
  const previous = briefing.stories[index - 1];
  const next = briefing.stories[index + 1];
  const artwork = selectArtwork(briefing.stories);

  useEffect(() => {
    if (!ready || !body.current) return;
    const saved = savedReading.current;
    if (saved?.storyId === story.id && saved.date === briefing.briefingDate) {
      if (
        !location.hash &&
        (saved.progress ?? 0) > 3 &&
        (saved.progress ?? 0) < 98
      )
        setResume(saved.progress!);
    } else {
      update((current) => ({
        ...current,
        lastRead: {
          date: briefing.briefingDate,
          storyId: story.id,
          progress: 0,
        },
      }));
    }
    let frame = 0;
    let timer: ReturnType<typeof setTimeout>;
    let interacted = false;
    let latest = 0;
    const persist = () => {
      if (!interacted) return;
      update((current) =>
        current.lastRead?.storyId === story.id &&
        current.lastRead?.progress === latest
          ? current
          : {
              ...current,
              lastRead: {
                date: briefing.briefingDate,
                storyId: story.id,
                progress: latest,
              },
            },
      );
    };
    const measure = () => {
      if (!body.current) return;
      const bounds = body.current.getBoundingClientRect();
      latest = readingProgress(
        window.scrollY,
        readingRange(
          bounds.top + window.scrollY,
          bounds.height,
          window.innerHeight,
        ),
      );
      setProgress(latest);
    };
    const scroll = () => {
      interacted = true;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
      clearTimeout(timer);
      timer = setTimeout(persist, 250);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(body.current);
    measure();
    window.addEventListener('scroll', scroll, { passive: true });
    window.addEventListener('resize', measure);
    window.addEventListener('pagehide', persist);
    return () => {
      persist();
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      observer.disconnect();
      window.removeEventListener('scroll', scroll);
      window.removeEventListener('resize', measure);
      window.removeEventListener('pagehide', persist);
    };
  }, [briefing.briefingDate, ready, story.id, update]);

  const resumeReading = () => {
    if (!body.current || resume === null) return;
    const bounds = body.current.getBoundingClientRect();
    window.scrollTo({
      top: readingOffset(
        resume,
        readingRange(
          bounds.top + window.scrollY,
          bounds.height,
          window.innerHeight,
        ),
      ),
      behavior: 'auto',
    });
    setResume(null);
  };

  return (
    <div
      className={`reader-page ${focus ? 'reader-focused' : ''}`}
      data-reader-font={state.reader.font}
      data-reader-width={state.reader.width}
      data-reader-spacing={state.reader.spacing}
      style={
        {
          '--reader-scale': state.reader.scale / 100,
          '--reader-title-scale': state.reader.titleScale / 100,
        } as CSSProperties
      }
    >
      <ReaderHeader
        date={briefing.briefingDate}
        focus={focus}
        progress={progress}
        setFocus={setFocus}
      />
      <div className="reader-layout">
        <div className="reader-main-column">
          <details className="reader-mobile-index" ref={mobileIndex}>
            <summary>
              <span>
                <List size={15} /> 本期目录{' '}
                <b>
                  {String(index + 1).padStart(2, '0')} /{' '}
                  {String(briefing.stories.length).padStart(2, '0')}
                </b>
              </span>
              <ChevronDown size={15} />
            </summary>
            <ReaderIndex
              briefing={briefing}
              currentId={story.id}
              onNavigate={() => {
                if (mobileIndex.current) mobileIndex.current.open = false;
              }}
            />
          </details>
          {resume !== null && (
            <div className="reader-resume" role="status">
              <span>
                上次读到 <b>{resume}%</b>，接着读？
              </span>
              <button onClick={resumeReading}>
                回到上次位置 <ArrowRight size={14} />
              </button>
              <button
                className="icon-button small"
                aria-label="忽略上次阅读位置"
                onClick={() => setResume(null)}
              >
                <X size={15} />
              </button>
            </div>
          )}
          <main id="main-content" className="reader-article">
            <div className="reader-article-kicker">
              {sectionName(story) || '每日简报'}
            </div>
            <h1>{story.title}</h1>
            <p className="reader-deck">{standfirst(story)}</p>
            <div className="reader-meta-row">
              <span>
                <CalendarDays size={15} />
                {formatDate(briefing.briefingDate)}
              </span>
              <span>
                <Clock3 size={15} />
                {minutes} 分钟阅读
              </span>
              <ReaderActions story={story} date={briefing.briefingDate} />
            </div>
            {!story.image?.available &&
              !story.html.includes('data-gallery=') && (
                <Artwork kind={artwork[index]} priority />
              )}
            {story.image?.available && (
              <div className="reader-hero-image">
                <ImageGallery
                  images={[
                    {
                      src: href(`/${story.image.path}`),
                      alt: story.image.alt,
                      caption: [story.image.caption, story.image.source]
                        .filter(Boolean)
                        .join(' · '),
                    },
                  ]}
                />
              </div>
            )}
            <div ref={body} id="reader-body" className="reader-content">
              <MarkdownContent html={story.html} />
            </div>
            <div className="reader-end-mark" aria-hidden="true">
              <span />
              <ReaderStar size={10} />
              <span />
            </div>
            <SourcePanel story={story} />
            <div className="reader-tags" aria-label="相关主题">
              {story.tags.map((tag) => (
                <Link
                  prefetch={false}
                  href={`/search/?tag=${encodeURIComponent(tag)}`}
                  key={tag}
                >
                  # {tag}
                </Link>
              ))}
              {story.entities.map((entity) => (
                <Link
                  prefetch={false}
                  href={`/search/?entity=${encodeURIComponent(entity)}`}
                  key={entity}
                >
                  {entity}
                </Link>
              ))}
            </div>
            <section id="reader-next" className="reader-completion">
              <ReaderActions
                story={story}
                date={briefing.briefingDate}
                completion
              />
            </section>
            <nav className="reader-story-nav" aria-label="文章切换">
              {previous ? (
                <Link
                  prefetch={false}
                  href={storyPath(briefing.briefingDate, previous.id)}
                >
                  <StoryPreview
                    src={previous.cover}
                    kind={artwork[index - 1]}
                  />
                  <ArrowLeft size={16} />
                  <span>
                    <small>上一篇</small>
                    {previous.title}
                  </span>
                </Link>
              ) : (
                <Link
                  prefetch={false}
                  href={`/briefings/${briefing.briefingDate}/`}
                >
                  <ArrowLeft size={16} />
                  <span>
                    <small>本期导读</small>回到本期简报
                  </span>
                </Link>
              )}
              {next ? (
                <Link
                  prefetch={false}
                  href={storyPath(briefing.briefingDate, next.id)}
                >
                  <StoryPreview src={next.cover} kind={artwork[index + 1]} />
                  <span>
                    <small>下一篇</small>
                    {next.title}
                  </span>
                  <ArrowRight size={16} />
                </Link>
              ) : (
                <Link
                  prefetch={false}
                  href={`/briefings/${briefing.briefingDate}/#issue-outro`}
                >
                  <span>
                    <small>本期已到尾声</small>
                    {briefing.outro ? '阅读本期结语' : '返回本期简报'}
                  </span>
                  <ArrowRight size={16} />
                </Link>
              )}
            </nav>
            <div className="reader-footer-link">
              <Link
                prefetch={false}
                href={`/briefings/${briefing.briefingDate}/`}
              >
                <ChevronUp size={15} /> 回到本期简报
              </Link>
              <a href="#main-content">
                <ChevronUp size={15} /> 返回顶部
              </a>
            </div>
          </main>
        </div>
        <div className="reader-side-column">
          <div className="reader-side-sticky">
            <ReaderIndex briefing={briefing} currentId={story.id} />
            <nav className="reader-page-outline" aria-label="本文导航">
              <a href="#reader-body">文章正文</a>
              <a href="#reader-sources">来源</a>
              <a href="#reader-next">接着阅读</a>
            </nav>
            <aside className="reader-side-note">
              阅读进度 {progress}%
              <progress value={progress} max={100} aria-label="文章阅读进度" />
            </aside>
          </div>
        </div>
      </div>
      <ReaderDock focus={focus} />
      <footer className="reader-footer">
        <Link prefetch={false} href="/">
          每日简报
        </Link>
        <ReaderStar size={8} />
        <Link prefetch={false} href="/archive/">
          往期简报
        </Link>
        <ReaderStar size={8} />
        <Link prefetch={false} href="/search/">
          探索主题
        </Link>
        <ReaderStar size={8} />
        <Link prefetch={false} href="/bookmarks/">
          我的收藏
        </Link>
      </footer>
    </div>
  );
}
