'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowUpRight, BookOpen, LoaderCircle } from 'lucide-react';
import type { BriefingMeta } from '@/lib/content';
import { href } from '@/lib/paths';
import './briefing-navigation.css';

const issuePath = (date: string) => `/briefings/${date}/`;

function canPrefetch() {
  const connection = (
    navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }
  ).connection;
  return (
    navigator.onLine &&
    !connection?.saveData &&
    !['slow-2g', '2g'].includes(connection?.effectiveType || '')
  );
}

/** Share the router cache between calendar intent and adjacent-issue warming. */
export function useBriefingNavigation(
  meta: BriefingMeta[],
  currentDate?: string,
) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, setPending] = useState<BriefingMeta | null>(null);
  const [visible, setVisible] = useState(false);
  const [slow, setSlow] = useState(false);
  const warmed = useRef(new Set<string>());
  const intentTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dates = useMemo(
    () => new Map(meta.map((item) => [item.briefingDate, item])),
    [meta],
  );

  useEffect(() => {
    setPending(null);
  }, [pathname, currentDate]);

  useEffect(() => {
    setVisible(false);
    setSlow(false);
    if (!pending) return;
    // Cached switches should not flash a loading panel or wait for an animation.
    const reveal = setTimeout(() => setVisible(true), 120);
    const reassure = setTimeout(() => setSlow(true), 8000);
    return () => {
      clearTimeout(reveal);
      clearTimeout(reassure);
    };
  }, [pending]);

  const prefetch = useCallback(
    (date: string) => {
      if (
        date === currentDate ||
        !dates.has(date) ||
        warmed.current.has(date) ||
        !canPrefetch()
      )
        return;
      warmed.current.add(date);
      router.prefetch(issuePath(date), {
        // The public shim types this runtime string as Next's nominal enum.
        kind: 'full' as NonNullable<
          Parameters<typeof router.prefetch>[1]
        >['kind'],
        onInvalidate: () => {
          warmed.current.delete(date);
        },
      });
    },
    [currentDate, dates, router],
  );

  const clearIntent = useCallback(() => {
    if (intentTimer.current !== null) clearTimeout(intentTimer.current);
    intentTimer.current = null;
  }, []);

  useEffect(() => clearIntent, [clearIntent]);

  useEffect(() => {
    if (!currentDate || pending || !canPrefetch()) return;
    const position = meta.findIndex(
      (item) => item.briefingDate === currentDate,
    );
    const neighbours = [meta[position + 1], meta[position - 1]].filter(Boolean);
    let idle: number | undefined;
    // Let hydration and first paint finish before spending bandwidth on neighbours.
    const timer = setTimeout(() => {
      const warm = () =>
        neighbours.forEach((item) => prefetch(item.briefingDate));
      if ('requestIdleCallback' in window)
        idle = window.requestIdleCallback(warm, { timeout: 2000 });
      else warm();
    }, 1000);
    return () => {
      clearTimeout(timer);
      if (idle !== undefined) window.cancelIdleCallback(idle);
    };
  }, [currentDate, meta, pending, prefetch]);

  const targetDate = (target: EventTarget | null) => {
    if (!(target instanceof Element)) return;
    const button = target.closest<HTMLButtonElement>('button[data-date]');
    if (button) return button.dataset.date;
    const anchor = target.closest<HTMLAnchorElement>('a[href]');
    if (!anchor || anchor.origin !== location.origin) return;
    const prefix = href('/briefings/');
    if (!anchor.pathname.startsWith(prefix)) return;
    const date = anchor.pathname.slice(prefix.length).replace(/\/$/, '');
    return dates.has(date) ? date : undefined;
  };

  const warmIntent = (event: SyntheticEvent) => {
    const date = targetDate(event.target);
    clearIntent();
    if (!date) return;
    if (event.type === 'focus') prefetch(date);
    else intentTimer.current = setTimeout(() => prefetch(date), 80);
  };

  const navigate = (date: string) => {
    const issue = dates.get(date);
    if (!issue) return;
    if (date === currentDate) {
      if (pending) {
        router.replace(pathname, { scroll: false });
        setPending(null);
      }
      return;
    }
    if (pending?.briefingDate === date) return;
    setPending(issue);
    router.push(issuePath(date));
  };

  const onClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const anchor = (event.target as Element).closest<HTMLAnchorElement>(
      'a[href]',
    );
    if (
      !anchor ||
      anchor.hasAttribute('download') ||
      anchor.hasAttribute('data-direct-open') ||
      (anchor.target && anchor.target !== '_self')
    )
      return;
    const date = targetDate(anchor);
    if (!date) return;
    // Keep normal links for copy/open-in-new-tab and use one path for SPA switches.
    event.preventDefault();
    navigate(date);
  };

  const cancel = () => {
    if (pending) router.replace(pathname, { scroll: false });
    setPending(null);
  };

  return {
    pending,
    visible: Boolean(pending && visible),
    slow,
    navigate,
    cancel,
    interactionProps: {
      onClickCapture,
      onPointerOver: warmIntent,
      onPointerOut: clearIntent,
      onFocusCapture: warmIntent,
    },
  };
}

export function BriefingTransition({
  pending,
  visible,
  slow,
  contentKey,
  children,
}: {
  pending: BriefingMeta | null;
  visible: boolean;
  slow: boolean;
  contentKey: string;
  children: ReactNode;
}) {
  return (
    <div className="briefing-transition" data-loading={visible || undefined}>
      <div
        className="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {pending ? `正在打开 ${pending.briefingDate} 的简报` : ''}
      </div>
      {visible && pending && (
        <div className="briefing-transition-overlay">
          <section className="briefing-loading-card" aria-label="简报加载状态">
            <div className="briefing-loading-heading">
              <span className="briefing-loading-icon">
                <BookOpen size={21} />
              </span>
              <span>正在翻开这一期</span>
              <LoaderCircle
                className="briefing-loading-spinner"
                size={17}
                aria-hidden="true"
              />
            </div>
            <time dateTime={pending.briefingDate}>
              {pending.briefingDate.replaceAll('-', '.')}
              <span>科技简报</span>
            </time>
            <div className="briefing-loading-meta">
              <span>{pending.count} 条精选</span>
              <span>{pending.tags.slice(0, 2).join(' / ')}</span>
            </div>
            <p className="briefing-loading-summary">{pending.summary}</p>
            <div className="briefing-loading-footer">
              <p role="status">
                {slow
                  ? '加载比平时久一些，可以切换日期或直接打开。'
                  : '正在准备内容，片刻后即可阅读。'}
              </p>
              {slow && (
                <a
                  href={href(issuePath(pending.briefingDate))}
                  data-direct-open
                >
                  直接打开 <ArrowUpRight size={14} />
                </a>
              )}
            </div>
            <div className="briefing-loading-track" aria-hidden="true">
              <span />
            </div>
          </section>
        </div>
      )}
      <div
        className="briefing-transition-content"
        aria-busy={Boolean(pending)}
        inert={visible}
      >
        <div className="briefing-page-enter" key={contentKey}>
          {children}
        </div>
      </div>
    </div>
  );
}
