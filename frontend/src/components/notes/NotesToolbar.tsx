import type { ReactElement } from 'react';
import { Search, X } from 'lucide-react';
import { useEffect, useEffectEvent, useId, useState } from 'react';
import { SEARCH_MAX_LENGTH } from '../../api/notes';
import { SORT_OPTIONS } from '../../lib/dashboard-query';
import type { DashboardQuery } from '../../lib/dashboard-query';
import { cn } from '../../lib/cn';

/** How long the search waits after the last key press before it runs. */
export const SEARCH_DELAY_MS = 300;

interface NotesToolbarProps {
  query: DashboardQuery;
  onSearch: (search: string) => void;
  onPinnedOnlyChange: (pinnedOnly: boolean) => void;
  onSortChange: (value: (typeof SORT_OPTIONS)[number]) => void;
}

const segment =
  'rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors aria-pressed:bg-surface aria-pressed:text-ink aria-pressed:shadow-sm';

/** Search box, "All / Pinned" filter and sort menu for the dashboard. */
export function NotesToolbar({
  query,
  onSearch,
  onPinnedOnlyChange,
  onSortChange,
}: NotesToolbarProps): ReactElement {
  const sortId = useId();
  const [draft, setDraft] = useState(query.search);
  // When the URL changes from outside (Back button, "Clear search"), show its search text.
  const [urlSearch, setUrlSearch] = useState(query.search);
  if (query.search !== urlSearch) {
    setUrlSearch(query.search);
    setDraft(query.search);
  }

  // Always calls the latest `onSearch`, without restarting the timer when the parent re-renders.
  const runSearch = useEffectEvent((text: string) => {
    onSearch(text);
  });

  // Run the search once the user pauses typing.
  useEffect(() => {
    if (draft === query.search) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      runSearch(draft);
    }, SEARCH_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [draft, query.search]);

  const sortValue = `${query.sort}-${query.order}`;

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="relative flex-1">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
        />
        <input
          type="search"
          aria-label="Search notes"
          placeholder="Search titles and text…"
          maxLength={SEARCH_MAX_LENGTH}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              // Search now instead of waiting for the pause.
              onSearch(draft);
            } else if (event.key === 'Escape' && draft !== '') {
              event.preventDefault();
              setDraft('');
              onSearch('');
            }
          }}
          className="h-11 w-full rounded-full border border-control-border bg-surface pr-11 pl-10 text-[15px] text-ink transition-colors placeholder:text-ink-muted hover:border-ink-muted focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-0 [&::-webkit-search-cancel-button]:hidden"
        />
        {draft !== '' && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setDraft('');
              onSearch('');
            }}
            className="absolute top-1/2 right-1.5 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-ink-muted hover:bg-surface-muted hover:text-ink"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        )}
      </div>

      <div className="flex items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Show"
          className="flex rounded-full border border-line bg-surface-muted p-1 text-ink-muted"
        >
          <button
            type="button"
            aria-pressed={!query.pinnedOnly}
            className={segment}
            onClick={() => {
              onPinnedOnlyChange(false);
            }}
          >
            All
          </button>
          <button
            type="button"
            aria-pressed={query.pinnedOnly}
            className={segment}
            onClick={() => {
              onPinnedOnlyChange(true);
            }}
          >
            Pinned
          </button>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor={sortId} className="text-sm text-ink-muted">
            Sort
          </label>
          <select
            id={sortId}
            value={sortValue}
            onChange={(event) => {
              const option = SORT_OPTIONS.find((item) => item.value === event.target.value);
              if (option) {
                onSortChange(option);
              }
            }}
            className={cn(
              'h-10 rounded-[var(--radius-control)] border border-control-border bg-surface px-3 text-sm text-ink',
              'hover:border-ink-muted focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-0',
            )}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
