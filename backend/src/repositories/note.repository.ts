import { col, fn, Op } from 'sequelize';
import type { InferAttributes, Order, WhereOptions } from 'sequelize';
import { Note } from '../models';
import type { ListNotesQuery, NoteSummary } from '../services/note.types';
import { escapeLikePattern } from '../utils/html';

/** Characters of plain text shown on a note card. */
export const EXCERPT_LENGTH = 200;

export interface CreateNoteData {
  userId: number;
  title: string;
  content: string;
  contentText: string;
  isPinned: boolean;
}

export interface NoteChanges {
  title?: string;
  content?: string;
  contentText?: string;
  isPinned?: boolean;
}

export interface NotePage {
  rows: NoteSummary[];
  total: number;
}

type NoteAttributes = InferAttributes<Note>;

/** `excerpt` is computed in SQL, so it is not one of the model's typed attributes. */
function readExcerpt(note: Note): string {
  const values = note.get({ plain: true }) as unknown as Record<string, unknown>;
  return typeof values.excerpt === 'string' ? values.excerpt : '';
}

/**
 * The only place that talks to the `notes` table.
 * Every read, update and delete requires the owner's userId, so one user can never
 * reach another user's notes. A note that belongs to someone else looks "not found".
 */
export const noteRepository = {
  create: (data: CreateNoteData): Promise<Note> => Note.create(data),

  findForUser: (noteId: number, userId: number): Promise<Note | null> =>
    Note.findOne({ where: { id: noteId, userId } }),

  listForUser: async (userId: number, query: ListNotesQuery): Promise<NotePage> => {
    const conditions: WhereOptions<NoteAttributes>[] = [{ userId }];

    if (query.pinned !== undefined) {
      conditions.push({ isPinned: query.pinned });
    }
    if (query.search !== undefined) {
      // Replacements are escaped by Sequelize, so this is safe from SQL injection;
      // escapeLikePattern makes % and _ match themselves instead of acting as wildcards.
      const pattern = `%${escapeLikePattern(query.search)}%`;
      conditions.push({
        [Op.or]: [{ title: { [Op.like]: pattern } }, { contentText: { [Op.like]: pattern } }],
      });
    }

    const direction = query.order === 'asc' ? 'ASC' : 'DESC';
    // Pinned notes first, then the chosen sort. The id makes the order stable across pages.
    const order: Order = [
      ['isPinned', 'DESC'],
      [query.sort, direction],
      ['id', direction],
    ];

    const { rows, count } = await Note.findAndCountAll({
      where: { [Op.and]: conditions },
      attributes: [
        'id',
        'title',
        'isPinned',
        'createdAt',
        'updatedAt',
        // Only the start of the text is read, never the full HTML.
        [fn('LEFT', col('content_text'), EXCERPT_LENGTH), 'excerpt'],
      ],
      order,
      limit: query.limit,
      offset: (query.page - 1) * query.limit,
    });

    return {
      total: count,
      rows: rows.map((note) => ({
        id: note.id,
        title: note.title,
        excerpt: readExcerpt(note),
        isPinned: note.isPinned,
        createdAt: note.createdAt,
        updatedAt: note.updatedAt,
      })),
    };
  },

  /** `silent: true` keeps updatedAt unchanged (used when only the pin changes). */
  update: (note: Note, changes: NoteChanges, options: { silent: boolean }): Promise<Note> =>
    note.update(changes, { silent: options.silent }),

  /** Returns how many rows were deleted: 1, or 0 if the note does not exist for this user. */
  deleteForUser: (noteId: number, userId: number): Promise<number> =>
    Note.destroy({ where: { id: noteId, userId } }),
};
