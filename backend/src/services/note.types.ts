export type NoteSortField = 'updatedAt' | 'createdAt' | 'title';
export type SortOrder = 'asc' | 'desc';

/** A full note, as returned by "get one", "create" and "update". */
export interface NoteDto {
  id: number;
  title: string;
  /** Sanitized HTML. */
  content: string;
  isPinned: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/** A note card in the list: a short plain-text preview instead of the full HTML. */
export interface NoteSummary {
  id: number;
  title: string;
  excerpt: string;
  isPinned: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateNoteInput {
  title: string;
  content: string;
  isPinned: boolean;
}

/** Only the fields being changed are present. */
export interface UpdateNoteInput {
  title?: string;
  content?: string;
  isPinned?: boolean;
}

export interface ListNotesQuery {
  /** Words to find in the title or visible text. */
  search?: string;
  /** true = only pinned notes, false = only unpinned, undefined = all. */
  pinned?: boolean;
  sort: NoteSortField;
  order: SortOrder;
  page: number;
  limit: number;
}

export interface Pagination {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface NoteList {
  notes: NoteSummary[];
  pagination: Pagination;
}
