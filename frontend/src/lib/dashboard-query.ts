import { SEARCH_MAX_LENGTH } from '../api/notes';
import type { NoteSortField, SortOrder } from '../api/notes';

/** What the dashboard shows. It lives in the URL, so refresh and Back keep it. */
export interface DashboardQuery {
  search: string;
  pinnedOnly: boolean;
  sort: NoteSortField;
  order: SortOrder;
  page: number;
}

export const DEFAULT_QUERY: DashboardQuery = {
  search: '',
  pinnedOnly: false,
  sort: 'updatedAt',
  order: 'desc',
  page: 1,
};

/** The sort menu. Each value is "<field>-<order>", e.g. "title-asc". */
export const SORT_OPTIONS: {
  value: string;
  label: string;
  sort: NoteSortField;
  order: SortOrder;
}[] = [
  { value: 'updatedAt-desc', label: 'Last edited', sort: 'updatedAt', order: 'desc' },
  { value: 'updatedAt-asc', label: 'Least recently edited', sort: 'updatedAt', order: 'asc' },
  { value: 'createdAt-desc', label: 'Newest first', sort: 'createdAt', order: 'desc' },
  { value: 'createdAt-asc', label: 'Oldest first', sort: 'createdAt', order: 'asc' },
  { value: 'title-asc', label: 'Title A–Z', sort: 'title', order: 'asc' },
  { value: 'title-desc', label: 'Title Z–A', sort: 'title', order: 'desc' },
];

const SORT_FIELDS = new Set<string>(['updatedAt', 'createdAt', 'title']);
const MAX_PAGE = 100_000;

function isSortField(value: string | null): value is NoteSortField {
  return value !== null && SORT_FIELDS.has(value);
}

/** Reads the URL. Anything missing or invalid falls back to the default, so links never break. */
export function parseDashboardQuery(params: URLSearchParams): DashboardQuery {
  const sort = params.get('sort');
  const order = params.get('order');
  const page = Number(params.get('page'));
  return {
    search: (params.get('q') ?? '').slice(0, SEARCH_MAX_LENGTH),
    pinnedOnly: params.get('filter') === 'pinned',
    sort: isSortField(sort) ? sort : DEFAULT_QUERY.sort,
    order: order === 'asc' || order === 'desc' ? order : DEFAULT_QUERY.order,
    page: Number.isInteger(page) && page >= 1 && page <= MAX_PAGE ? page : 1,
  };
}

/** Writes the URL, leaving out default values to keep it short. */
export function toSearchParams(query: DashboardQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.search.trim() !== '') {
    params.set('q', query.search);
  }
  if (query.pinnedOnly) {
    params.set('filter', 'pinned');
  }
  if (query.sort !== DEFAULT_QUERY.sort || query.order !== DEFAULT_QUERY.order) {
    params.set('sort', query.sort);
    params.set('order', query.order);
  }
  if (query.page > 1) {
    params.set('page', String(query.page));
  }
  return params;
}

/** True when a search or filter is narrowing the list (so "no results" differs from "no notes"). */
export function isFiltered(query: DashboardQuery): boolean {
  return query.search.trim() !== '' || query.pinnedOnly;
}
