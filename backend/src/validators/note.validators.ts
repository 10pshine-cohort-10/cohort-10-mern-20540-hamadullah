import { z } from 'zod';
import type { CreateNoteInput, ListNotesQuery, UpdateNoteInput } from '../services/note.types';

export const NOTE_TITLE_MAX_LENGTH = 200;
/** Limit on the HTML sent by the editor (about 15,000 words of formatted text). */
export const NOTE_CONTENT_MAX_LENGTH = 100_000;
export const SEARCH_MAX_LENGTH = 200;
export const DEFAULT_PAGE_SIZE = 12;
export const MAX_PAGE_SIZE = 50;
/** Largest value of the UNSIGNED INT `id` column. */
const MAX_NOTE_ID = 4_294_967_295;

const title = z
  .string({ error: 'Title is required.' })
  .trim()
  .min(1, 'Title is required.')
  .max(NOTE_TITLE_MAX_LENGTH, `Title must be at most ${NOTE_TITLE_MAX_LENGTH} characters.`);

const content = z
  .string({ error: 'Content must be text.' })
  .max(NOTE_CONTENT_MAX_LENGTH, 'Content must be at most 100,000 characters.');

const isPinned = z.boolean({ error: 'isPinned must be true or false.' });

/**
 * Strict objects reject any field we do not expect, such as userId, id or createdAt.
 * The owner always comes from the login cookie, and the database sets ids and dates.
 */
const bodyOptions = {
  error: (issue: { code?: string; keys?: string[] }) =>
    issue.code === 'unrecognized_keys'
      ? `These fields cannot be set: ${(issue.keys ?? []).join(', ')}.`
      : 'The request body must be a JSON object.',
};

const createNoteSchema = z.strictObject(
  {
    title,
    content: content.default(''),
    isPinned: isPinned.default(false),
  },
  bodyOptions,
);

const updateNoteSchema = z
  .strictObject(
    {
      title: title.optional(),
      content: content.optional(),
      isPinned: isPinned.optional(),
    },
    bodyOptions,
  )
  .refine((changes) => Object.keys(changes).length > 0, {
    error: 'Send at least one of: title, content, isPinned.',
  });

const listNotesQuerySchema = z.object({
  search: z
    .string({ error: 'search must be a single text value.' })
    .trim()
    .max(SEARCH_MAX_LENGTH, `search must be at most ${SEARCH_MAX_LENGTH} characters.`)
    .optional()
    // An empty search box means "no search".
    .transform((value) => (value === '' ? undefined : value)),
  pinned: z
    .enum(['true', 'false'], { error: 'pinned must be "true" or "false".' })
    .optional()
    .transform((value) => (value === undefined ? undefined : value === 'true')),
  sort: z
    .enum(['updatedAt', 'createdAt', 'title'], {
      error: 'sort must be one of: updatedAt, createdAt, title.',
    })
    .default('updatedAt'),
  order: z.enum(['asc', 'desc'], { error: 'order must be "asc" or "desc".' }).default('desc'),
  page: z.coerce
    .number({ error: 'page must be a whole number of 1 or more.' })
    .int('page must be a whole number of 1 or more.')
    .min(1, 'page must be a whole number of 1 or more.')
    .default(1),
  limit: z.coerce
    .number({ error: `limit must be a whole number from 1 to ${MAX_PAGE_SIZE}.` })
    .int(`limit must be a whole number from 1 to ${MAX_PAGE_SIZE}.`)
    .min(1, `limit must be a whole number from 1 to ${MAX_PAGE_SIZE}.`)
    .max(MAX_PAGE_SIZE, `limit must be a whole number from 1 to ${MAX_PAGE_SIZE}.`)
    .default(DEFAULT_PAGE_SIZE),
});

const noteIdParamsSchema = z.object({
  id: z
    .string()
    .regex(/^[1-9]\d{0,9}$/, 'Note id must be a positive whole number.')
    .transform(Number)
    .refine((id) => id <= MAX_NOTE_ID, 'Note id must be a positive whole number.'),
});

// The return types check at compile time that each schema matches what the service expects.
export const parseCreateNote = (body: unknown): CreateNoteInput => createNoteSchema.parse(body);
export const parseUpdateNote = (body: unknown): UpdateNoteInput => updateNoteSchema.parse(body);
export const parseListNotesQuery = (query: unknown): ListNotesQuery =>
  listNotesQuerySchema.parse(query);
export const parseNoteId = (params: unknown): number => noteIdParamsSchema.parse(params).id;
