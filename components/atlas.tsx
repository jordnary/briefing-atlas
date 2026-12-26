'use client';
import './edition.css';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { MarkdownContent } from './markdown-content';
import { SiteHeader } from './site-header';
import {
  Artwork,
  EditorialStar,
  editionDate,
  sectionName,
  standfirst,
} from './editorial';
import {
  BriefingTransition,
  useBriefingNavigation,
} from './briefing-navigation';
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Link as LinkIcon,
  Search,
  ChevronDown,
  Upload,
  X,
} from 'lucide-react';
import type { Briefing, BriefingMeta, IndexStory, Story } from '@/lib/content';
import { href, storyHref, storyPath } from '@/lib/paths';
import {
  isDate,
  monthDays,
  shanghaiDate,
  shiftMonth,
  validateReadingState,
} from '@/lib/domain.mjs';
import {
  createSearchIndex,
  isSearchIndexPayload,
  searchStoriesDetailed,
  searchPresentation,
  SEARCH_FIELD_LABELS,
  type SearchResult,
  type HighlightRange,
} from '@/lib/search.mjs';
import {
  defaultSearchState,
  writeSearchState,
  type SearchState,
} from '@/lib/search-state.mjs';
import { executeSearchTool, searchToolSchema } from '@/lib/search-tool.mjs';
import { SearchControls } from './search-controls';
import { ResultsPagination } from './results-pagination';
import { useSearchState } from './use-search-state';
import { useReading, type ReadingState } from './reading-provider';
import { requestCompanionReaction } from '@/lib/companion-events';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
type View = 'latest' | 'issue' | 'archive' | 'search' | 'bookmarks';
type Props = {
  view: View;
  meta: BriefingMeta[];
  briefing?: Briefing;
  entities?: string[];
};
function Choice({
  label,
  value,
  onChange,
  items,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  items: { value: string; label: string }[];
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v || '')}>
      <SelectTrigger aria-label={label} className="filter-select">
        <SelectValue>
          {items.find((item) => item.value === value)?.label || label}
        </SelectValue>
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        {items.map((item) => (
          <SelectItem value={item.value} key={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
function NoResults({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Empty className="empty-state">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Search />
        </EmptyMedia>
        <EmptyTitle className="empty-title">{title}</EmptyTitle>
        <EmptyDescription>{children}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
function Calendar({
  meta,
  month,
  setMonth,
  selected,
  onDate,
  pendingDate,
}: {
  meta: BriefingMeta[];
  month: string;
  setMonth: (m: string) => void;
  selected: string;
  onDate: (date: string) => void;
  pendingDate?: string;
}) {
  const [today, setToday] = useState('');
  const calendarRef = useRef<HTMLDivElement>(null);
  useEffect(() => setToday(shanghaiDate()), []);
  const available = new Map(
    meta.map((item) => [item.briefingDate, item.count]),
  );
  const selectDate = (date: string) => {
    onDate(date);
    if (available.has(date)) {
      const picker = calendarRef.current?.closest('details');
      if (picker) {
        picker.open = false;
        picker.querySelector('summary')?.focus({ preventScroll: true });
      }
    }
  };
  const go = (e: React.KeyboardEvent<HTMLButtonElement>, date: string) => {
    const offsets: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    if (!(e.key in offsets)) return;
    e.preventDefault();
    const next = new Date(`${date}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + offsets[e.key]);
    const target = next.toISOString().slice(0, 10);
    if (Number(target.slice(0, 4)) < 1900 || Number(target.slice(0, 4)) > 2100)
      return;
    setMonth(target.slice(0, 7));
    requestAnimationFrame(() =>
      calendarRef.current
        ?.querySelector<HTMLButtonElement>(`[data-date="${target}"]`)
        ?.focus(),
    );
  };
  return (
    <div className="calendar" ref={calendarRef}>
      <div className="calendar-title">
        <label className="month-input-label">
          <span className="sr-only">简报年月</span>
          <input
            aria-label="简报年月"
            type="month"
            min="1900-01"
            max="2100-12"
            value={month}
            onChange={(e) => {
              if (
                /^\d{4}-\d{2}$/.test(e.target.value) &&
                isDate(`${e.target.value}-01`)
              )
                setMonth(e.target.value);
            }}
          />
        </label>
        <button
          className="icon-button small"
          aria-label="上个月"
          disabled={month <= '1900-01'}
          onClick={() => setMonth(shiftMonth(month, -1))}
        >
          <ChevronLeft size={17} />
        </button>
        <button
          className="icon-button small"
          aria-label="下个月"
          disabled={month >= '2100-12'}
          onClick={() => setMonth(shiftMonth(month, 1))}
        >
          <ChevronRight size={17} />
        </button>
      </div>
      <div className="calendar-grid" role="group" aria-label={`${month} 日历`}>
        {'一二三四五六日'.split('').map((day) => (
          <span className="weekday" key={day}>
            {day}
          </span>
        ))}
        {monthDays(month).map((date: string | null, index: number) =>
          date ? (
            <button
              key={date}
              data-date={date}
              data-pending={date === pendingDate || undefined}
              onKeyDown={(event) => go(event, date)}
              onClick={() => selectDate(date)}
              aria-label={`${date}，${available.has(date) ? `${available.get(date)} 条简报内容` : '暂无简报'}${date === today ? '，今天' : ''}`}
              aria-pressed={selected === date}
              aria-current={date === today ? 'date' : undefined}
              className={`${selected === date ? 'selected ' : ''}${available.has(date) ? 'has-issue ' : ''}${date === today ? 'today' : ''}`}
            >
              {Number(date.slice(-2))}
              {available.has(date) && <i />}
            </button>
          ) : (
            <span key={`blank-${index}`} />
          ),
        )}
      </div>
      <p className="calendar-note">
        <i /> 有简报 <span>◎ 今天</span>
      </p>
      <label className="date-jump">
        日期直达
        <input
          aria-label="日期直达"
          type="date"
          min="1900-01-01"
          max="2100-12-31"
          value={selected}
          onChange={(e) => {
            if (isDate(e.target.value)) {
              setMonth(e.target.value.slice(0, 7));
              selectDate(e.target.value);
            }
          }}
        />
      </label>
      <button
        className="text-button calendar-latest"
        onClick={() => {
          if (!meta[0]) return;
          setMonth(meta[0].briefingDate.slice(0, 7));
          selectDate(meta[0].briefingDate);
        }}
      >
        回到最新一期 <ArrowRight size={14} />
      </button>
    </div>
  );
}
// Search and bookmark results mount after the index arrives. Stagger only
// the rows entering together, so a long list never builds up a delay.
let resultObserver: IntersectionObserver | undefined;
function revealResult(row: HTMLElement | null) {
  if (
    !row ||
    !('IntersectionObserver' in window) ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    return;

  resultObserver ??= new IntersectionObserver((entries, observer) => {
    let delay = 0;
    const visible = entries.filter((entry) => entry.isIntersecting);
    visible.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
    for (const { target } of visible) {
      if (
        !(target instanceof HTMLElement) ||
        target.dataset.entry !== 'pending'
      )
        continue;
      observer.unobserve(target);
      target.style.setProperty('--entry-delay', `${delay}ms`);
      target.dataset.entry = 'visible';
      delay = Math.min(delay + 85, 340);
    }
  });
  const observer = resultObserver;
  row.dataset.entry = 'pending';
  observer.observe(row);
  const finish = () => {
    observer.unobserve(row);
    delete row.dataset.entry;
    row.style.removeProperty('--entry-delay');
    row.removeEventListener('animationend', finish);
    row.removeEventListener('focusin', onFocus);
  };
  const onFocus = () => {
    if (row.matches(':has(:focus-visible)')) finish();
  };
  row.addEventListener('animationend', finish);
  row.addEventListener('focusin', onFocus);
  return finish;
}

function StoryCard({
  story,
  date,
  variant = 'result',
  art,
  full = false,
  searchResult,
}: {
  story: Story;
  date: string;
  variant?: 'lead' | 'secondary' | 'result';
  art?: string;
  full?: boolean;
  searchResult?: SearchResult<IndexStory>;
}) {
  const { state, ready, update, notify } = useReading();
  const presentation = useMemo(
    () => (searchResult ? searchPresentation(searchResult) : null),
    [searchResult],
  );
  const [expanded, setExpanded] = useState(full),
    [imageFailed, setImageFailed] = useState(false);
  useEffect(() => {
    setExpanded(full);
  }, [full]);
  useEffect(() => {
    const expand = () => {
      if (decodeURIComponent(location.hash.slice(1)) === story.id)
        setExpanded(true);
    };
    expand();
    window.addEventListener('hashchange', expand);
    return () => window.removeEventListener('hashchange', expand);
  }, [story.id]);
  const marked = state.bookmarks.includes(story.id),
    read = state.read.includes(story.id);
  const setPosition = () =>
    update((s) =>
      s.lastRead?.storyId === story.id
        ? s
        : { ...s, lastRead: { date, storyId: story.id } },
    );
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(
        new URL(storyHref(date, story.id), location.origin).href,
      );
      notify('已复制这条新闻的直达链接。');
    } catch {
      notify('未能复制链接。可右键标题链接，选择复制链接地址。');
    }
  };
  const lead = variant === 'lead';
  const result = variant === 'result';
  const Heading = lead ? 'h1' : result ? 'h3' : 'h2';
  const path = storyPath(date, story.id);
  const tag = story.tags[0];
  const section = sectionName(story);
  const previewLabel = expanded ? '收起预览' : '展开预览';
  return (
    <article
      ref={result ? revealResult : undefined}
      id={story.id}
      data-story-date={date}
      className={`story-card ${variant} ${story.title.length < 24 ? 'short-title' : ''} ${expanded ? 'expanded' : ''} ${read ? 'is-read' : ''}`}
    >
      <div className="story-content">
        <div className="story-meta">
          {lead ? (
            <>
              <span>本期头条</span>
              <time dateTime={date}>{editionDate(date)}</time>
            </>
          ) : !result && section && section !== tag ? (
            <span>{section}</span>
          ) : (
            tag && (
              <Link
                prefetch={false}
                href={`/search/?tag=${encodeURIComponent(tag)}`}
              >
                {tag}
              </Link>
            )
          )}
          {result && <time dateTime={date}>{editionDate(date)}</time>}
          {read && (
            <span className="read-badge">
              <Check size={14} />
              已读
            </span>
          )}
        </div>
        <Heading>
          <Link prefetch={false} href={path}>
            <Highlight value={story.title} ranges={presentation?.title} />
          </Link>
        </Heading>
        {!expanded && !result && (
          <p className="story-summary">{standfirst(story)}</p>
        )}
        {!expanded && result && !presentation?.snippet && (
          <p className="story-summary">
            <Highlight
              value={
                presentation?.summary?.length
                  ? story.summary
                  : standfirst(story)
              }
              ranges={presentation?.summary}
            />
          </p>
        )}
        {presentation?.snippet && (
          <p className="search-excerpt">
            <span className="search-excerpt-label">
              {SEARCH_FIELD_LABELS[presentation.snippet.field]}
            </span>
            <Highlight
              value={presentation.snippet.text}
              ranges={presentation.snippet.ranges}
            />
          </p>
        )}

        <div className="story-actions">
          {(lead || result) && (
            <Link prefetch={false} className="reader-entry" href={path}>
              阅读全文 <ArrowRight size={20} />
            </Link>
          )}
          <button
            className={`icon-button save-button ${marked ? 'is-active' : ''}`}
            aria-label={marked ? '取消收藏' : '收藏新闻'}
            data-tip={marked ? '取消收藏' : '收藏新闻'}
            aria-pressed={marked}
            disabled={!ready}
            onClick={() => {
              update((s) => ({
                ...s,
                bookmarks: marked
                  ? s.bookmarks.filter((id) => id !== story.id)
                  : [...s.bookmarks, story.id],
              }));
              if (!marked) requestCompanionReaction('mission_complete');
              notify(marked ? '已取消收藏。' : '已加入我的收藏。');
            }}
          >
            <Bookmark size={21} fill={marked ? 'currentColor' : 'none'} />
          </button>

          <button
            className="icon-button"
            aria-label="复制新闻链接"
            data-tip="复制链接"
            onClick={copy}
          >
            <LinkIcon size={21} />
          </button>
          <button
            className={`icon-button ${read ? 'is-active' : ''}`}
            disabled={!ready}
            aria-label={read ? '标记为未读' : '标记为已读'}
            data-tip={read ? '标记为未读' : '标记为已读'}
            onClick={() => {
              update((s) => ({
                ...s,
                read: read
                  ? s.read.filter((id) => id !== story.id)
                  : [...s.read, story.id],
              }));
              if (!read) requestCompanionReaction('complete');
            }}
          >
            <Check size={19} />
          </button>

          <button
            className="icon-button"
            aria-label={previewLabel}
            data-tip={previewLabel}
            aria-expanded={expanded}
            onClick={() => {
              setExpanded(!expanded);
              setPosition();
            }}
          >
            <ChevronDown size={19} />
          </button>
        </div>
      </div>
      {!expanded &&
        (art ||
          story.image?.available ||
          story.html.includes('data-gallery=')) && (
          <Link
            className="cover-link"
            aria-hidden="true"
            tabIndex={-1}
            prefetch={false}
            href={path}
          >
            <Artwork
              illustration={art}
              image={story.image}
              gallery={story.html}
              priority={lead}
            />
          </Link>
        )}
      {expanded && (
        <div className="expanded-story">
          <MarkdownContent html={story.html} />
          {story.image &&
            (story.image.available && !imageFailed ? (
              <figure>
                <img
                  src={href(`/${story.image.path}`)}
                  alt={story.image.alt}
                  width={800}
                  height={450}
                  loading="lazy"
                  onError={() => setImageFailed(true)}
                />
                <figcaption>
                  {story.image.caption} · {story.image.source}
                </figcaption>
              </figure>
            ) : (
              <div className="image-fallback">
                配图暂不可用 · {story.image.alt}
              </div>
            ))}
          <div className="source-box">
            {story.eventDate && <p>事件日期：{story.eventDate}</p>}
            <ul>
              {story.sources.length ? (
                story.sources.map((source) => (
                  <li key={source.url}>
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ExternalLink size={13} />
                      {source.title}
                    </a>
                  </li>
                ))
              ) : (
                <li>来源尚未补全。</li>
              )}
            </ul>
          </div>
          <div className="tag-list">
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
          <Link
            prefetch={false}
            className="related-link"
            href={`/search/?q=${encodeURIComponent(story.entities.at(-1) || story.tags[0] || story.title)}`}
          >
            沿这个主题继续阅读 <ArrowUpRight size={14} />
          </Link>
        </div>
      )}
    </article>
  );
}
function Highlight({
  value,
  ranges = [],
}: {
  value: string;
  ranges?: HighlightRange[];
}) {
  if (!ranges.length)
    return (
      <>
        {value.split(/(\b[a-zA-Z]+-\d+\b)/g).map((part, i) =>
          i % 2 ? (
            <span key={i} style={{ whiteSpace: 'nowrap' }}>
              {part}
            </span>
          ) : (
            part
          ),
        )}
      </>
    );
  let offset = 0;
  const parts: React.ReactNode[] = [];
  for (const [start, end] of ranges) {
    parts.push(
      value.slice(offset, start),
      <mark key={start}>{value.slice(start, end)}</mark>,
    );
    offset = end;
  }
  parts.push(value.slice(offset));
  return <>{parts}</>;
}

function Issue({
  briefing,
  meta,
}: {
  briefing: Briefing;
  meta: BriefingMeta[];
}) {
  const { state } = useReading();
  const { stories, briefingDate: date } = briefing;
  const position = meta.findIndex((item) => item.briefingDate === date);
  const previous = meta[position + 1],
    next = meta[position - 1];
  const art = briefing.illustrations;
  const full = state.view === 'full';
  const read = stories.filter((item) => state.read.includes(item.id)).length;
  const [lead, ...rest] = stories;
  return (
    <>
      {lead && (
        <StoryCard
          story={lead}
          date={date}
          variant="lead"
          art={art[lead.id]}
          full={full}
        />
      )}
      <div className="secondary-grid">
        {rest.map((story) => (
          <StoryCard
            key={story.id}
            story={story}
            date={date}
            variant="secondary"
            art={art[story.id]}
            full={full}
          />
        ))}
      </div>
      <div className="edition-extra">
        <details>
          <summary>
            本期导读 <ChevronDown size={16} />
          </summary>
          {briefing.introHtml ? (
            <MarkdownContent html={briefing.introHtml} />
          ) : (
            <p>{briefing.summary}</p>
          )}
        </details>
        {briefing.outroHtml && (
          <details
            id="issue-outro"
            ref={(element) => {
              if (element && location.hash === '#issue-outro')
                element.open = true;
            }}
          >
            <summary>
              结语 <ChevronDown size={16} />
            </summary>
            <MarkdownContent html={briefing.outroHtml} />
          </details>
        )}
        <span aria-live="polite">
          已读 {read} / {stories.length}
        </span>
      </div>
      <nav className="issue-pagination" aria-label="相邻简报">
        {previous ? (
          <Link prefetch={false} href={`/briefings/${previous.briefingDate}/`}>
            <ArrowLeft size={16} />
            <span>
              上一期<small>{previous.briefingDate}</small>
            </span>
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link prefetch={false} href={`/briefings/${next.briefingDate}/`}>
            <span>
              下一期<small>{next.briefingDate}</small>
            </span>
            <ArrowRight size={16} />
          </Link>
        ) : (
          <span className="muted">已经是最新一期</span>
        )}
      </nav>
    </>
  );
}
function Archive({
  meta,
  month,
  setMonth,
  selected,
}: {
  meta: BriefingMeta[];
  month: string;
  setMonth: (month: string) => void;
  selected: string;
}) {
  const [all, setAll] = useState(false);
  const list = all
    ? meta
    : meta.filter((item) => item.briefingDate.startsWith(month));
  const years = [...new Set(meta.map((item) => item.briefingDate.slice(0, 4)))];
  const year = month.slice(0, 4);
  return (
    <>
      <div className="page-heading">
        <h1>往期简报</h1>
        <div className="archive-controls">
          <Choice
            label="选择年份"
            value={year}
            onChange={(y) => {
              setMonth(`${y}-${month.slice(5, 7)}`);
              setAll(false);
            }}
            items={[...new Set([...years, year])]
              .sort()
              .reverse()
              .map((y) => ({ value: y, label: `${y} 年` }))}
          />
          <button
            className={`pill ${all ? 'active' : ''}`}
            onClick={() => setAll(!all)}
          >
            {all ? '返回所选月份' : '全部简报'}
          </button>
        </div>
      </div>
      <div className="month-overview">
        {Array.from({ length: 12 }, (_, i) => {
          const m = `${year}-${String(i + 1).padStart(2, '0')}`;
          const count = meta.filter((item) =>
            item.briefingDate.startsWith(m),
          ).length;
          return (
            <button
              key={m}
              title={`${count} 期`}
              data-empty={!count || undefined}
              className={!all && m === month ? 'active' : ''}
              onClick={() => {
                setMonth(m);
                setAll(false);
              }}
              aria-pressed={!all && m === month}
            >
              {i + 1} 月
            </button>
          );
        })}
      </div>
      {selected && !meta.some((item) => item.briefingDate === selected) && (
        <div className="date-empty" role="status">
          {selected} 暂无简报。可以选择有圆点标记的日期，或浏览以下简报。
        </div>
      )}
      <div className="section-heading">
        <h2>
          {all
            ? '全部简报'
            : `${month.slice(0, 4)} 年 ${Number(month.slice(5))} 月`}{' '}
          <span>{list.length} 期</span>
        </h2>
      </div>
      {list.length ? (
        Object.entries(
          Object.groupBy(list, (item) => item.briefingDate.slice(0, 7)),
        ).map(([group, items]) => (
          <section key={group}>
            {all && <h3 className="archive-group-title">{group}</h3>}
            {items?.map((item) => (
              <Link
                prefetch={false}
                className="archive-item"
                href={`/briefings/${item.briefingDate}/`}
                key={item.id}
              >
                <time dateTime={item.briefingDate}>
                  <b>{item.briefingDate.slice(-2)}</b>
                  <small>{item.briefingDate.slice(0, 7)}</small>
                </time>
                <div>
                  <p className="story-meta">{item.count} 条精选</p>
                  <h3>{item.leadTitle}</h3>
                </div>
                <ArrowUpRight size={18} />
              </Link>
            ))}
          </section>
        ))
      ) : (
        <NoResults title="这个月还没有简报">
          试试有内容的月份，或
          <button className="text-button" onClick={() => setAll(true)}>
            查看全部简报
          </button>
          。
        </NoResults>
      )}
    </>
  );
}
function useIndex() {
  const [index, setIndex] = useState<IndexStory[] | null>(null),
    [error, setError] = useState(false),
    [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    fetch(href('/search-index.json'), {
      signal: controller.signal,
      cache: 'no-cache',
    })
      .then((response) => {
        if (!response.ok) throw new Error('Index unavailable');
        return response.json();
      })
      .then((value) => {
        if (!isSearchIndexPayload(value)) throw new Error('Invalid index');
        if (!controller.signal.aborted) setIndex(value);
      })
      .catch((error) => {
        if (error.name !== 'AbortError') setError(true);
      });
    return () => controller.abort();
  }, [attempt]);
  return { index, error, retry: () => retry((n) => n + 1) };
}
function SearchNavigationSync({ sync }: { sync: () => void }) {
  const params = useSearchParams();
  useEffect(sync, [params, sync]);
  return null;
}
const RESULTS_PER_PAGE = 20;
function SearchView({
  entities,
  bookmarks = false,
}: {
  entities: string[];
  bookmarks?: boolean;
}) {
  const { state, ready, update, notify } = useReading();
  const { index, error, retry } = useIndex();
  const {
    filters,
    page,
    changePage,
    paramsReady,
    change,
    submit,
    shareUrl,
    syncLocation,
  } = useSearchState();
  const heading = useRef<HTMLHeadingElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const deferredFilters = useDeferredValue(filters);
  const prepared = useMemo(() => createSearchIndex(index || []), [index]);
  const search = useMemo(
    () => searchStoriesDetailed(prepared, deferredFilters),
    [prepared, deferredFilters],
  );
  const results = useMemo(() => {
    const saved = new Set(state.bookmarks),
      read = new Set(state.read);
    return search.results.filter(
      ({ story }) =>
        (!bookmarks || saved.has(story.id)) &&
        (deferredFilters.read === 'all' ||
          (deferredFilters.read === 'read'
            ? read.has(story.id)
            : !read.has(story.id))),
    );
  }, [search, bookmarks, state.bookmarks, state.read, deferredFilters.read]);
  const totalPages = Math.max(1, Math.ceil(results.length / RESULTS_PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const offset = (currentPage - 1) * RESULTS_PER_PAGE;
  const visibleResults = results.slice(offset, offset + RESULTS_PER_PAGE);
  const searching = filters !== deferredFilters;
  const loaded = Boolean(index && ready && paramsReady);
  const goToPage = (next: number) => {
    if (next === currentPage) return;
    changePage(next);
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: 'start' });
  };
  const clear = () => change(defaultSearchState());
  const share = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl());
      notify('已复制搜索链接，包含筛选条件、排序、权重和页码。');
    } catch {
      notify('未能复制链接。可复制浏览器地址栏中的搜索地址。');
    }
  };
  useEffect(() => {
    // A shared URL or removal of the last bookmark can exceed the last page.
    if (loaded && !searching && page > totalPages) changePage(totalPages, true);
  }, [loaded, searching, page, totalPages, changePage]);
  useEffect(() => {
    type Tool = {
      name: string;
      description: string;
      inputSchema: object;
      annotations: object;
      execute: (input: unknown) => unknown;
    };
    const context = (
      document as Document & {
        modelContext?: {
          registerTool: (
            tool: Tool,
            options: { signal: AbortSignal },
          ) => void | Promise<void>;
        };
      }
    ).modelContext;
    if (!context || !index || bookmarks) return;
    const lifecycle = new AbortController();
    try {
      void Promise.resolve(
        context.registerTool(
          {
            name: 'search_briefing_archive',
            description:
              'Search published news using Boolean expressions, phrases, field weights and date filters. Returns paginated stable links and match fields without changing reading records.',
            inputSchema: searchToolSchema,
            annotations: { readOnlyHint: true, untrustedContentHint: true },
            execute: (input) => executeSearchTool(prepared, input, storyHref),
          },
          { signal: lifecycle.signal },
        ),
      ).catch(() => {});
    } catch {
      /* Unsupported experimental registry must not affect reading. */
    }
    return () => lifecycle.abort();
  }, [index, prepared, bookmarks]);
  const exportBackup = () => {
    const blob = new Blob(
      [
        JSON.stringify(
          { ...state, exportedAt: new Date().toISOString() },
          null,
          2,
        ),
      ],
      { type: 'application/json' },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `briefing-atlas-backup-${shanghaiDate()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify('阅读记录备份已导出。请保存到安全的位置。');
  };
  const importBackup = async (file?: File) => {
    if (!file) return;
    try {
      if (file.size > 5 * 1024 * 1024)
        throw new Error('备份文件不能超过 5 MB。');
      const incoming = validateReadingState(
        JSON.parse(await file.text()),
      ) as ReadingState;
      update((current) => ({
        ...incoming,
        bookmarks: [...new Set([...current.bookmarks, ...incoming.bookmarks])],
        read: [...new Set([...current.read, ...incoming.read])],
      }));
      notify('备份已合并，现有收藏和已读记录均已保留。');
    } catch (error) {
      notify(
        error instanceof SyntaxError
          ? '文件不是有效的 JSON 备份。'
          : error instanceof Error
            ? error.message
            : '无法导入此文件。',
      );
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };
  return (
    <>
      {paramsReady && <SearchNavigationSync sync={syncLocation} />}
      <div className="page-heading">
        <h1>{bookmarks ? '我的收藏' : '探索主题'}</h1>
        {bookmarks && (
          <div className="backup-toolbar">
            <button
              className="icon-button"
              data-tip="导出备份"
              aria-label="导出备份"
              disabled={!ready}
              onClick={exportBackup}
            >
              <ArrowDownToLine size={21} />
            </button>
            <button
              className="icon-button"
              data-tip="导入备份"
              aria-label="导入备份"
              disabled={!ready}
              onClick={() => fileRef.current?.click()}
            >
              <Upload size={20} />
            </button>
            <input
              ref={fileRef}
              className="sr-only"
              tabIndex={-1}
              aria-label="导入阅读备份文件"
              type="file"
              accept="application/json,.json"
              onChange={(e) => void importBackup(e.target.files?.[0])}
            />
          </div>
        )}
      </div>
      <SearchControls
        value={filters}
        onChange={change}
        onSubmit={submit}
        entities={entities}
        invalid={!searching && search.errors.length > 0}
      />
      {!searching && search.errors.length > 0 && (
        <div className="search-query-warning" id="search-errors" role="alert">
          <strong>请调整搜索条件</strong>
          <ul>
            {search.errors.map((error, i) => (
              <li key={i}>{error.message}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="section-heading search-results-heading">
        <h2 ref={heading} tabIndex={-1}>
          {bookmarks ? '收藏内容' : filters.q ? '搜索结果' : '全部内容'}{' '}
          <span role="status" aria-live="polite" aria-atomic="true">
            {loaded
              ? searching
                ? '正在搜索…'
                : search.errors.length
                  ? '条件无效'
                  : `${results.length} 条`
              : ''}
          </span>
          {loaded && !searching && totalPages > 1 && (
            <span className="sr-only">
              第 {currentPage} 页，共 {totalPages} 页
            </span>
          )}
        </h2>
        <div className="search-result-tools">
          <label>
            <span className="sr-only">排序方式</span>
            <select
              aria-label="排序方式"
              value={filters.sort}
              onChange={(e) =>
                change({ sort: e.target.value as SearchState['sort'] })
              }
            >
              <option value="relevance">相关度优先</option>
              <option value="newest">最新优先</option>
              <option value="oldest">最早优先</option>
            </select>
          </label>
          <button
            className="icon-button"
            aria-label="复制搜索链接"
            data-tip="复制搜索链接"
            onClick={() => void share()}
            disabled={!paramsReady}
          >
            <LinkIcon size={18} />
          </button>
          {Boolean(writeSearchState(filters)) && (
            <button className="text-button" onClick={clear}>
              重置搜索
              <X size={13} />
            </button>
          )}
        </div>
      </div>
      {error ? (
        <NoResults title="暂时无法加载内容">
          请检查网络后
          <button className="text-button" onClick={retry}>
            重新加载
          </button>
          。
        </NoResults>
      ) : !loaded ? (
        <Empty className="empty-state loading-text" role="status">
          <EmptyHeader>
            <EmptyMedia className="loading-mark" aria-hidden="true">
              <EditorialStar size={32} />
            </EmptyMedia>
            <EmptyTitle className="empty-title loading-message">
              正在加载简报
              <span className="loading-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            </EmptyTitle>
            {/* Reserve the line occupied by the empty bookmarks link. */}
            <EmptyDescription className="h-[1lh]" aria-hidden="true" />
          </EmptyHeader>
        </Empty>
      ) : search.errors.length ? null : !results.length ? (
        <NoResults
          title={
            bookmarks && !state.bookmarks.length
              ? '还没有收藏的内容'
              : '没有找到符合条件的内容'
          }
        >
          {bookmarks && !state.bookmarks.length ? (
            <>
              <Link prefetch={false} href="/" className="text-button">
                去阅读最新简报 <ArrowRight size={16} />
              </Link>
            </>
          ) : (
            <>
              试试减少条件、使用 OR / 任一关键词、英文前缀（如 agent*），或
              <button className="text-button" onClick={clear}>
                重置搜索
              </button>
              。
            </>
          )}
        </NoResults>
      ) : (
        <>
          {visibleResults.map((result) => (
            <StoryCard
              key={result.story.id}
              story={result.story}
              date={result.story.briefingDate}
              searchResult={result}
            />
          ))}
          {totalPages > 1 && (
            <ResultsPagination
              page={currentPage}
              total={totalPages}
              onChange={goToPage}
            />
          )}
        </>
      )}
    </>
  );
}
export default function Atlas({ view, meta, briefing, entities = [] }: Props) {
  const briefingDate = briefing?.briefingDate;
  const navigation = useBriefingNavigation(meta, briefingDate);
  const [month, setMonth] = useState(
      (briefing?.briefingDate || meta[0]?.briefingDate || shanghaiDate()).slice(
        0,
        7,
      ),
    ),
    [selected, setSelected] = useState(briefing?.briefingDate || ''),
    [emptyDate, setEmptyDate] = useState('');
  const { state } = useReading();
  useEffect(() => {
    if (!briefingDate) return;
    setSelected(briefingDate);
    setMonth(briefingDate.slice(0, 7));
    setEmptyDate('');
  }, [briefingDate]);
  useEffect(() => {
    if (view === 'archive') {
      const date = new URLSearchParams(location.search).get('date');
      if (date && isDate(date)) {
        setMonth(date.slice(0, 7));
        setSelected(date);
      }
    }
  }, [view]);
  const onDate = (date: string) => {
    setSelected(date);
    if (meta.some((item) => item.briefingDate === date)) {
      setEmptyDate('');
      navigation.navigate(date);
      return;
    }
    navigation.cancel();
    setEmptyDate(date);
    if (view === 'archive')
      history.replaceState(
        history.state,
        '',
        `${href('/archive/')}?date=${date}`,
      );
  };
  return (
    <>
      <div
        className={`workspace ${view === 'issue' || view === 'latest' ? '' : 'wide-content'}`}
        {...navigation.interactionProps}
      >
        <SiteHeader
          date={
            navigation.pending?.briefingDate ||
            briefingDate ||
            meta[0]?.briefingDate ||
            ''
          }
        >
          <Calendar
            meta={meta}
            month={month}
            setMonth={setMonth}
            selected={navigation.pending?.briefingDate || selected}
            onDate={onDate}
            pendingDate={navigation.pending?.briefingDate}
          />
          {emptyDate && (
            <p className="calendar-empty" role="status">
              {emptyDate} 暂无简报
            </p>
          )}
        </SiteHeader>
        <main id="main-content">
          <BriefingTransition
            pending={navigation.pending}
            visible={navigation.visible}
            slow={navigation.slow}
            contentKey={briefing?.briefingDate || view}
          >
            {(view === 'latest' || view === 'issue') && briefing ? (
              <Issue briefing={briefing} meta={meta} />
            ) : view === 'latest' || view === 'issue' ? (
              <NoResults title="第一期简报即将见面">
                之后可以在这里阅读最新内容，或按日期回看。
              </NoResults>
            ) : view === 'archive' ? (
              <Archive
                meta={meta}
                month={month}
                setMonth={setMonth}
                selected={navigation.pending?.briefingDate || selected}
              />
            ) : (
              <SearchView
                entities={entities}
                bookmarks={view === 'bookmarks'}
              />
            )}
          </BriefingTransition>
        </main>

        <footer className="site-footer">
          <Link prefetch={false} href="/">
            Briefing Atlas
          </Link>
          {state.lastRead &&
            meta.some((item) => item.briefingDate === state.lastRead?.date) && (
              <Link
                prefetch={false}
                href={storyPath(state.lastRead.date, state.lastRead.storyId)}
              >
                <BookOpen size={16} />
                继续上次阅读
              </Link>
            )}
          <a href="#main-content" aria-label="返回顶部" data-tip="返回顶部">
            <ArrowUp size={18} />
          </a>
        </footer>
      </div>
    </>
  );
}
