import { apiClient } from './client';
import type { ApiSuccess } from './client';

/** Limits shared with the backend validators. */
export const NOTE_TITLE_MAX_LENGTH = 200;
export const NOTE_CONTENT_MAX_LENGTH = 100_000;
export const SEARCH_MAX_LENGTH = 200;
export const NOTES_PAGE_SIZE = 12;

export type NoteSortField = 'updatedAt' | 'createdAt' | 'title';
export type SortOrder = 'asc' | 'desc';

/** A note card in the list. Dates arrive as ISO strings. */
export interface NoteSummary {
  id: number;
  title: string;
  /** Up to 200 characters of the note's plain text. */
  excerpt: string;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
}

/** A full note. `content` is HTML that the server has already sanitized. */
export interface Note {
  id: number;
  title: string;
  content: string;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Pagination {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface NotePage {
  notes: NoteSummary[];
  pagination: Pagination;
}

export interface ListNotesParams {
  search: string;
  pinnedOnly: boolean;
  sort: NoteSortField;
  order: SortOrder;
  page: number;
  limit?: number;
}

export interface NoteInput {
  title: string;
  content: string;
}

/** Only the query values the backend needs; empty search and "all notes" are left out. */
function toQueryParams(params: ListNotesParams): Record<string, string> {
  const query: Record<string, string> = {
    sort: params.sort,
    order: params.order,
    page: String(params.page),
    limit: String(params.limit ?? NOTES_PAGE_SIZE),
  };
  const search = params.search.trim();
  if (search !== '') {
    query.search = search;
  }
  if (params.pinnedOnly) {
    query.pinned = 'true';
  }
  return query;
}

type NoteResponse = ApiSuccess<{ note: Note }>;

export const notesApi = {
  /** One page of the logged-in user's notes. Pass a signal to cancel an outdated request. */
  list: async (params: ListNotesParams, signal?: AbortSignal): Promise<NotePage> =>
    (
      await apiClient.get<ApiSuccess<NotePage>>('/notes', {
        params: toQueryParams(params),
        signal,
      })
    ).data.data,

  get: async (id: number, signal?: AbortSignal): Promise<Note> =>
    (await apiClient.get<NoteResponse>(`/notes/${id}`, { signal })).data.data.note,

  create: async (input: NoteInput): Promise<Note> =>
    (await apiClient.post<NoteResponse>('/notes', input)).data.data.note,

  update: async (id: number, changes: Partial<NoteInput> & { isPinned?: boolean }): Promise<Note> =>
    (await apiClient.patch<NoteResponse>(`/notes/${id}`, changes)).data.data.note,

  remove: async (id: number): Promise<void> => {
    await apiClient.delete(`/notes/${id}`);
  },

  /** How many notes the user has in total (asks for one item and reads the total). */
  count: async (signal?: AbortSignal): Promise<number> =>
    (
      await notesApi.list(
        { search: '', pinnedOnly: false, sort: 'updatedAt', order: 'desc', page: 1, limit: 1 },
        signal,
      )
    ).pagination.totalItems,
};
