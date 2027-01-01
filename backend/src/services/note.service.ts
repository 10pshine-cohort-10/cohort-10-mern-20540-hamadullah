import type { Note } from '../models';
import { noteRepository } from '../repositories/note.repository';
import type { NoteChanges } from '../repositories/note.repository';
import { AppError } from '../utils/app-error';
import { htmlToText, sanitizeNoteHtml } from '../utils/html';
import type {
  CreateNoteInput,
  ListNotesQuery,
  NoteDto,
  NoteList,
  UpdateNoteInput,
} from './note.types';

export function toNoteDto(note: Note): NoteDto {
  return {
    id: note.id,
    title: note.title,
    content: note.content,
    isPinned: note.isPinned,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
  };
}

/** Same answer for "does not exist" and "belongs to someone else", so ids reveal nothing. */
function noteNotFound(): AppError {
  return new AppError(404, 'NOT_FOUND', 'Note not found.');
}

/** Cleans the HTML and derives the searchable plain text from the cleaned version. */
function prepareContent(html: string): { content: string; contentText: string } {
  const content = sanitizeNoteHtml(html);
  return { content, contentText: htmlToText(content) };
}

export const noteService = {
  create: async (userId: number, input: CreateNoteInput): Promise<NoteDto> => {
    const note = await noteRepository.create({
      userId,
      title: input.title,
      isPinned: input.isPinned,
      ...prepareContent(input.content),
    });
    return toNoteDto(note);
  },

  list: async (userId: number, query: ListNotesQuery): Promise<NoteList> => {
    const { rows, total } = await noteRepository.listForUser(userId, query);
    const totalPages = Math.ceil(total / query.limit);
    return {
      notes: rows,
      pagination: {
        page: query.page,
        limit: query.limit,
        totalItems: total,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPreviousPage: query.page > 1,
      },
    };
  },

  get: async (userId: number, noteId: number): Promise<NoteDto> => {
    const note = await noteRepository.findForUser(noteId, userId);
    if (!note) {
      throw noteNotFound();
    }
    return toNoteDto(note);
  },

  update: async (userId: number, noteId: number, input: UpdateNoteInput): Promise<NoteDto> => {
    const note = await noteRepository.findForUser(noteId, userId);
    if (!note) {
      throw noteNotFound();
    }

    const changes: NoteChanges = {};
    if (input.title !== undefined) {
      changes.title = input.title;
    }
    if (input.content !== undefined) {
      Object.assign(changes, prepareContent(input.content));
    }
    if (input.isPinned !== undefined) {
      changes.isPinned = input.isPinned;
    }

    // Pinning is not an edit, so it should not move the note to "recently edited".
    const onlyPinChanged = input.title === undefined && input.content === undefined;
    const updated = await noteRepository.update(note, changes, { silent: onlyPinChanged });
    return toNoteDto(updated);
  },

  remove: async (userId: number, noteId: number): Promise<void> => {
    const deleted = await noteRepository.deleteForUser(noteId, userId);
    if (deleted === 0) {
      throw noteNotFound();
    }
  },
};
