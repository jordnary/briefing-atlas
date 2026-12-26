'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  defaultSearchState,
  readSearchState,
  writeSearchState,
  type SearchState,
} from '@/lib/search-state.mjs';

export function useSearchState() {
  const [filters, setFilters] = useState(defaultSearchState);
  const [page, setPage] = useState(1);
  const [paramsReady, setReady] = useState(false);
  const current = useRef(filters);
  const committed = useRef('');
  const observed = useRef('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancel = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  const relativeUrl = useCallback((value: SearchState, number = 1) => {
    const params = new URLSearchParams(writeSearchState(value));
    if (number > 1) params.set('page', String(number));
    const query = params.toString();
    return `${location.pathname}${query ? `?${query}` : ''}${location.hash}`;
  }, []);
  const applyLocation = useCallback(() => {
    cancel();
    current.current = readSearchState(location.search);
    const number = Number(new URLSearchParams(location.search).get('page'));
    setPage(Number.isSafeInteger(number) && number > 0 ? number : 1);
    committed.current = `${location.pathname}${location.search}${location.hash}`;
    observed.current = committed.current;
    setFilters(current.current);
    setReady(true);
  }, [cancel]);
  const syncLocation = useCallback(() => {
    if (
      `${location.pathname}${location.search}${location.hash}` !==
      observed.current
    )
      applyLocation();
  }, [applyLocation]);
  useEffect(() => {
    syncLocation();
    window.addEventListener('popstate', applyLocation);
    return () => {
      cancel();
      window.removeEventListener('popstate', applyLocation);
    };
  }, [applyLocation, cancel, syncLocation]);
  const change = useCallback(
    (patch: Partial<SearchState>) => {
      current.current = { ...current.current, ...patch };
      setFilters(current.current);
      setPage(1);
      cancel();
      // Debounce URL writes so rapid typing does not hit the History API rate limit.
      timer.current = setTimeout(() => {
        // Our own URL writes must not reset the submitted-search history.
        observed.current = relativeUrl(current.current);
        history.replaceState(history.state, '', observed.current);
      }, 200);
    },
    [cancel, relativeUrl],
  );
  const submit = useCallback(() => {
    cancel();
    setPage(1);
    const url = relativeUrl(current.current);
    observed.current = url;
    // Preserve the previous submitted search before creating a new history entry.
    if (url !== committed.current) {
      history.replaceState(history.state, '', committed.current);
      history.pushState(history.state, '', url);
      committed.current = url;
    } else history.replaceState(history.state, '', url);
  }, [cancel, relativeUrl]);
  const changePage = useCallback(
    (next: number, replace = false) => {
      cancel();
      const url = relativeUrl(current.current, next);
      observed.current = url;
      if (replace) {
        history.replaceState(history.state, '', url);
      } else {
        // Keep any pending filter edits on the page we are leaving.
        history.replaceState(
          history.state,
          '',
          relativeUrl(current.current, page),
        );
        history.pushState(history.state, '', url);
      }
      committed.current = url;
      setPage(next);
    },
    [cancel, page, relativeUrl],
  );
  const shareUrl = useCallback(
    () => new URL(relativeUrl(current.current, page), location.origin).href,
    [page, relativeUrl],
  );
  return {
    filters,
    page,
    changePage,
    paramsReady,
    change,
    submit,
    shareUrl,
    syncLocation,
  };
}
