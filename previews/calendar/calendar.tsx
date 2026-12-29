'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { EditorialStar } from '@/components/editorial';
import type { BriefingMeta } from '@/lib/content';
import { shanghaiDate, shiftMonth } from '@/lib/domain.mjs';
import './calendar.css';

type Props = {
  meta: BriefingMeta[];
  month: string;
  setMonth: (month: string) => void;
  selected: string;
  onDate: (date: string) => void;
  pendingDate?: string;
};

const pad = (n: number) => String(n).padStart(2, '0');
const supported = (date: string) => date >= '1900-01' && date < '2101-01';
function offsetDay(date: string, offset: number) {
  const day = new Date(date + 'T00:00:00Z');
  day.setUTCDate(day.getUTCDate() + offset);
  return day.toISOString().slice(0, 10);
}

export default function Calendar({
  meta,
  month,
  setMonth,
  selected,
  onDate,
  pendingDate,
}: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const [today, setToday] = useState('');
  const [overview, setOverview] = useState(false);
  const [direction, setDirection] = useState(0);
  const [hint, setHint] = useState('');
  const [cursor, setCursor] = useState('');
  const [year, number] = month.split('-').map(Number);
  const title = overview ? year + '年' : year + '年' + number + '月';
  const start = month + '-01';
  const leading = (new Date(start + 'T00:00:00Z').getUTCDay() + 6) % 7;
  const dates = Array.from({ length: 42 }, (_, i) =>
    offsetDay(start, i - leading),
  );
  const { issues, counts } = useMemo(() => {
    const issues = new Map<string, number>();
    const counts = new Map<string, number>();
    for (const { briefingDate, count } of meta) {
      issues.set(briefingDate, count);
      const key = briefingDate.slice(0, 7);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return { issues, counts };
  }, [meta]);

  useEffect(() => {
    setToday(shanghaiDate());
    const picker = panel.current?.closest('details');
    if (!picker) return;
    // The fixed backdrop belongs to details. Keep it in place through pointerup.
    const dismiss = (event: MouseEvent) => {
      if (event.target === picker) picker.open = false;
    };
    const reset = () => {
      if (!picker.open) {
        setOverview(false);
        setHint('');
        setCursor('');
        if (selected) setMonth(selected.slice(0, 7));
      }
    };
    picker.addEventListener('toggle', reset);
    picker.addEventListener('click', dismiss);
    return () => {
      picker.removeEventListener('toggle', reset);
      picker.removeEventListener('click', dismiss);
    };
  }, [selected, setMonth]);

  // Open once on arrival at the preview, including after a full refresh.
  useEffect(() => {
    const picker = panel.current?.closest('details');
    if (picker && location.pathname === '/') picker.open = true;
  }, []);

  function go(target: string, mode = overview) {
    if (!supported(target)) return;
    setDirection(mode !== overview ? 0 : target > month ? 1 : -1);
    setOverview(mode);
    setMonth(target);
    setHint('');
  }

  function select(date: string) {
    if (!issues.has(date)) {
      if (!date.startsWith(month)) go(date.slice(0, 7));
      setHint(date);
      return;
    }
    onDate(date);
    const picker = panel.current?.closest('details');
    if (picker) {
      picker.open = false;
      picker.querySelector('summary')?.focus({ preventScroll: true });
    }
  }

  function move(event: React.KeyboardEvent, date: string) {
    const steps: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    if (!(event.key in steps)) return;
    event.preventDefault();
    event.stopPropagation();
    const target = offsetDay(date, steps[event.key]);
    if (!supported(target)) return;
    if (!target.startsWith(month)) go(target.slice(0, 7));
    setCursor(target);
    setHint(target);
    requestAnimationFrame(() =>
      panel.current
        ?.querySelector<HTMLButtonElement>('[data-date="' + target + '"]')
        ?.focus({ preventScroll: true }),
    );
  }

  const tabDate = [cursor, selected, today, start].find((d) =>
    d.startsWith(month),
  );
  const step = overview ? 12 : 1;
  const label = (date: string) =>
    Number(date.slice(5, 7)) + '月' + Number(date.slice(-2)) + '日';
  const details = (date: string) =>
    issues.has(date) ? issues.get(date) + ' 篇' : '暂无简报';
  const total = overview
    ? meta.filter((item) => item.briefingDate.startsWith(year + '-')).length
    : counts.get(month);
  const status = hint
    ? (hint === today ? '今天' : label(hint)) + ' · ' + details(hint)
    : (overview ? '全年' : '本月') +
      (total ? '共 ' + total + ' 期' : '暂无简报');

  return (
    <div ref={panel} className="folio" data-direction={direction}>
      <div className="folio-head">
        <button
          className="folio-title"
          onClick={() => go(month, !overview)}
          aria-expanded={overview}
          aria-label={title + (overview ? '，返回日历' : '，选择月份')}
        >
          <span aria-live="polite" key={title}>
            {title}
          </span>
          <ChevronDown size={16} />
        </button>
        {[-1, 1].map((sign) => {
          const target = shiftMonth(month, sign * step);
          return (
            <button
              key={sign}
              className="folio-arrow"
              aria-label={
                (sign < 0 ? '上' : '下') + (overview ? '一年' : '个月')
              }
              disabled={!supported(target)}
              onClick={() => go(target)}
            >
              {sign < 0 ? (
                <ChevronLeft size={19} />
              ) : (
                <ChevronRight size={19} />
              )}
            </button>
          );
        })}
      </div>
      <div className="folio-body" role="group" aria-label={title}>
        {overview ? (
          <div className="folio-months folio-turn" key={year}>
            {Array.from({ length: 12 }, (_, i) => {
              const key = year + '-' + pad(i + 1);
              const count = counts.get(key);
              return (
                <button
                  key={key}
                  data-empty={!count || undefined}
                  aria-pressed={key === month}
                  onClick={() => go(key, false)}
                >
                  <strong>{i + 1}月</strong>
                  <small>{count ? count + ' 期' : '—'}</small>
                </button>
              );
            })}
          </div>
        ) : (
          <>
            <div className="folio-week">
              {Array.from('一二三四五六日', (d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
            <div
              key={month}
              className="folio-days folio-turn"
              onPointerLeave={() => setHint('')}
              onBlur={() => setHint('')}
            >
              {dates.map((date) => (
                <button
                  key={date}
                  data-date={date}
                  data-adjacent={!date.startsWith(month) || undefined}
                  data-available={issues.has(date) || undefined}
                  disabled={!supported(date)}
                  tabIndex={date === tabDate ? 0 : -1}
                  aria-pressed={date === (pendingDate || selected)}
                  aria-current={date === today ? 'date' : undefined}
                  aria-label={
                    date +
                    '，' +
                    details(date) +
                    (date === today ? '，今天' : '')
                  }
                  onKeyDown={(event) => move(event, date)}
                  onClick={() => select(date)}
                  onPointerEnter={() => setHint(date)}
                  onFocus={() => setHint(date)}
                >
                  <span>{Number(date.slice(-2))}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      <div className="folio-foot">
        <span>
          <EditorialStar size={13} />
          <span role="status">{status}</span>
        </span>
        <button
          disabled={!meta.length}
          onClick={() => select(meta[0].briefingDate)}
        >
          最新一期 <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
}
