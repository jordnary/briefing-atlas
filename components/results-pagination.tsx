'use client';

import { useSyncExternalStore } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const compactQuery = '(max-width: 540px)';
function subscribe(onChange: () => void) {
  const media = window.matchMedia(compactQuery);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

// Reserve both endpoints and replace distant ranges with one ellipsis each.
function pageNumbers(page: number, total: number, slots: number) {
  const range = (start: number, count: number) =>
    Array.from({ length: count }, (_, index) => start + index);
  if (total <= slots) return range(1, total);
  if (page <= slots - 3) return [...range(1, slots - 2), '…', total];
  if (page >= total - slots + 4)
    return [1, '…', ...range(total - slots + 3, slots - 2)];
  const count = slots - 4;
  return [1, '…', ...range(page - Math.floor(count / 2), count), '…', total];
}

export function ResultsPagination({
  page,
  total,
  onChange,
}: {
  page: number;
  total: number;
  onChange: (page: number) => void;
}) {
  const compact = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(compactQuery).matches,
    () => false,
  );
  return (
    <nav className="results-pagination" aria-label="结果分页">
      <button
        aria-label="上一页"
        disabled={page === 1}
        onClick={() => onChange(page - 1)}
      >
        <ChevronLeft size={19} />
      </button>
      {pageNumbers(page, total, compact ? 5 : 7).map((item, index) =>
        typeof item === 'number' ? (
          <button
            key={item}
            aria-label={`第 ${item} 页`}
            aria-current={item === page ? 'page' : undefined}
            onClick={() => onChange(item)}
          >
            {item}
          </button>
        ) : (
          <span key={`gap-${index}`} aria-hidden="true">
            {item}
          </span>
        ),
      )}
      <button
        aria-label="下一页"
        disabled={page === total}
        onClick={() => onChange(page + 1)}
      >
        <ChevronRight size={19} />
      </button>
    </nav>
  );
}
