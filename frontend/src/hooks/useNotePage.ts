import { useCallback, useEffect, useState } from 'react';
import { toApiError } from '../api/client';
import type { ApiError } from '../api/client';
import { notesApi } from '../api/notes';
import type { NotePage } from '../api/notes';
import type { DashboardQuery } from '../lib/dashboard-query';

interface Result {
  /** Which query this answer belongs to. */
  queryKey: string;
  /** Which reload of that query it belongs to. */
  reload: number;
  page: NotePage | null;
  error: ApiError | null;
}

export interface NotePageState {
  /** The notes to show. After a reload (pin, delete) the previous list stays until the new one arrives. */
  page: NotePage | null;
  error: ApiError | null;
  /** True while there is nothing to show yet: a new search/filter/sort/page, or "Try again" after an error. */
  loading: boolean;
  /** Fetches the current query again (after pin, delete or "Try again"). */
  reload: () => void;
}

/**
 * Loads one page of notes for the dashboard.
 * When the query changes, the previous request is cancelled and its late answer is ignored,
 * so an old search result can never replace a newer one.
 */
export function useNotePage(query: DashboardQuery): NotePageState {
  const { search, pinnedOnly, sort, order, page } = query;
  const queryKey = JSON.stringify([search.trim(), pinnedOnly, sort, order, page]);
  const [reloadCount, setReloadCount] = useState(0);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let isLatest = true;
    notesApi.list({ search, pinnedOnly, sort, order, page }, controller.signal).then(
      (data) => {
        if (isLatest) {
          setResult({ queryKey, reload: reloadCount, page: data, error: null });
        }
      },
      (error: unknown) => {
        if (isLatest) {
          setResult({ queryKey, reload: reloadCount, page: null, error: toApiError(error) });
        }
      },
    );
    return () => {
      isLatest = false;
      controller.abort();
    };
  }, [queryKey, search, pinnedOnly, sort, order, page, reloadCount]);

  const reload = useCallback(() => {
    setReloadCount((count) => count + 1);
  }, []);

  const sameQuery = result?.queryKey === queryKey;
  const current = sameQuery && result.reload === reloadCount;
  const shownPage = sameQuery ? result.page : null;
  const error = current ? result.error : null;
  return { page: shownPage, error, loading: shownPage === null && error === null, reload };
}
