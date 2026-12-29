'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  CalendarDays,
  ChevronDown,
  Moon,
  Search,
  Sun,
  SlidersHorizontal,
  Check,
} from 'lucide-react';
import { Masthead, editionDate } from './editorial';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { useReading } from './reading-provider';

const sections = [
  { path: '/', label: '每日简报' },
  { path: '/archive', label: '往期简报' },
  { path: '/search', label: '探索主题' },
  { path: '/bookmarks', label: '我的收藏' },
] as const;

function focusHeaderSearch(smooth = true) {
  const input = document.getElementById(
    'atlas-search-input',
  ) as HTMLInputElement | null;
  if (!input) return false;
  input.focus({ preventScroll: true });
  input.select();
  input.scrollIntoView({
    block: 'center',
    behavior:
      smooth && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'smooth'
        : 'auto',
  });
  return true;
}

export function SiteHeader({
  date,
  children,
}: {
  date: string;
  children: ReactNode;
}) {
  const pathname = (usePathname() || '/').replace(/\/$/, '') || '/';
  const router = useRouter();
  const picker = useRef<HTMLDetailsElement>(null);
  const { resolvedTheme, state, update } = useReading();
  const isIssue = /^\/briefings\/\d{4}-\d{2}-\d{2}$/.test(pathname);
  const activeIndex = isIssue
    ? 0
    : sections.findIndex((section) => section.path === pathname);
  const hasSearch = pathname === '/search' || pathname === '/bookmarks';
  const searchLabel = hasSearch
    ? pathname === '/bookmarks'
      ? '搜索收藏'
      : '定位搜索框'
    : '打开搜索页';
  const searchTarget = hasSearch
    ? '#atlas-search-input'
    : '/search/#atlas-search-input';

  useEffect(() => {
    if (activeIndex < 0) return;
    if (location.hash === '#atlas-search-input') focusHeaderSearch(false);
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && picker.current?.open) {
        picker.current.open = false;
        picker.current.querySelector('summary')?.focus();
      }
      if (
        !event.isComposing &&
        !event.repeat &&
        !event.altKey &&
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === 'k'
      ) {
        event.preventDefault();
        if (!focusHeaderSearch()) router.push('/search/#atlas-search-input');
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [router, pathname, activeIndex]);

  useEffect(() => {
    const outside = (event: Event) => {
      if (picker.current && !picker.current.contains(event.target as Node))
        picker.current.open = false;
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, []);
  const dark = resolvedTheme === 'dark';
  const toggleTheme = () =>
    update((s) => ({ ...s, theme: dark ? 'light' : 'dark' }));
  const themeLabel = dark ? '切换浅色模式' : '切换深色模式';
  return (
    <header className="site-header">
      <div className="mast">
        <details className="issue-date-picker" ref={picker}>
          <summary
            data-tip="切换简报日期"
            aria-label={'切换简报日期，' + editionDate(date)}
          >
            <CalendarDays size={20} />
            <time dateTime={date}>{editionDate(date)}</time>
            <ChevronDown size={16} />
          </summary>
          <div className="issue-popover">{children}</div>
        </details>
        <Link
          prefetch={false}
          className="brand"
          href="/"
          aria-label="Briefing Atlas"
        >
          <Masthead />
        </Link>
        <div className="header-actions">
          <Link
            prefetch={false}
            className="header-search icon-button"
            href={searchTarget}
            aria-label={searchLabel}
            aria-keyshortcuts="Control+k Meta+k"
            data-tip={`${searchLabel}（Ctrl+K / ⌘K）`}
            onClick={(event) => {
              if (
                !hasSearch ||
                event.ctrlKey ||
                event.metaKey ||
                event.shiftKey ||
                event.altKey ||
                event.button !== 0
              )
                return;
              event.preventDefault();
              focusHeaderSearch();
            }}
          >
            <Search size={22} />
          </Link>
          <DropdownMenu>
            <DropdownMenuTrigger
              className="icon-button"
              aria-label="阅读设置"
              data-tip="阅读设置"
            >
              <SlidersHorizontal size={21} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="settings-menu">
              {activeIndex === 0 &&
                ['summary', 'full'].map((view) => (
                  <DropdownMenuItem
                    key={view}
                    onClick={() => update((s) => ({ ...s, view }))}
                  >
                    {state.view === view ? (
                      <Check size={15} />
                    ) : (
                      <span className="menu-spacer" />
                    )}
                    {view === 'summary' ? '杂志视图' : '展开全文'}
                  </DropdownMenuItem>
                ))}
              {[16, 18, 20].map((size) => (
                <DropdownMenuItem
                  key={size}
                  onClick={() => update((s) => ({ ...s, fontSize: size }))}
                >
                  {state.fontSize === size ? (
                    <Check size={15} />
                  ) : (
                    <span className="menu-spacer" />
                  )}
                  {size === 16
                    ? '标准字号'
                    : size === 18
                      ? '舒适字号'
                      : '大号字体'}
                </DropdownMenuItem>
              ))}
              <DropdownMenuItem onClick={toggleTheme}>
                {dark ? <Sun /> : <Moon />}
                {themeLabel}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => update((s) => ({ ...s, theme: 'system' }))}
              >
                {state.theme === 'system' ? (
                  <Check size={15} />
                ) : (
                  <span className="menu-spacer" />
                )}
                跟随系统主题
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <button
            className="icon-button theme-button"
            aria-label={themeLabel}
            data-tip={themeLabel}
            onClick={toggleTheme}
          >
            {dark ? <Sun size={21} /> : <Moon size={21} />}
          </button>
        </div>
      </div>
      <nav aria-label="主导航">
        {sections.map(({ path, label }, index) => (
          <Link
            prefetch={false}
            key={path}
            className={activeIndex === index ? 'active' : ''}
            aria-current={
              activeIndex === index
                ? isIssue
                  ? 'location'
                  : 'page'
                : undefined
            }
            href={path === '/' ? path : `${path}/`}
          >
            {label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
