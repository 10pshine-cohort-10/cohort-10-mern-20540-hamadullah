import type { NextFunction, Request, Response } from 'express';
import { requireUser } from '../middlewares/authenticate';
import { noteService } from '../services/note.service';
import {
  parseCreateNote,
  parseListNotesQuery,
  parseNoteId,
  parseUpdateNote,
} from '../validators/note.validators';

// Activity logs record ids and field names only, never titles, content or search text.

/** POST /api/notes */
export async function createNote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = requireUser(req);
    const input = parseCreateNote(req.body);
    const note = await noteService.create(user.id, input);
    req.log.info({ event: 'note.created', userId: user.id, noteId: note.id }, 'Note created');
    res.status(201).json({ success: true, data: { note } });
  } catch (error) {
    next(error);
  }
}

/** GET /api/notes?search=&pinned=&sort=&order=&page=&limit= */
export async function listNotes(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = requireUser(req);
    const query = parseListNotesQuery(req.query);
    const result = await noteService.list(user.id, query);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

/** GET /api/notes/:id */
export async function getNote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = requireUser(req);
    const note = await noteService.get(user.id, parseNoteId(req.params));
    res.status(200).json({ success: true, data: { note } });
  } catch (error) {
    next(error);
  }
}

/** PATCH /api/notes/:id with any of { title, content, isPinned } */
export async function updateNote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = requireUser(req);
    const noteId = parseNoteId(req.params);
    const input = parseUpdateNote(req.body);
    const note = await noteService.update(user.id, noteId, input);
    req.log.info(
      { event: 'note.updated', userId: user.id, noteId, fields: Object.keys(input) },
      'Note updated',
    );
    res.status(200).json({ success: true, data: { note } });
  } catch (error) {
    next(error);
  }
}

/** DELETE /api/notes/:id */
export async function deleteNote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = requireUser(req);
    const noteId = parseNoteId(req.params);
    await noteService.remove(user.id, noteId);
    req.log.info({ event: 'note.deleted', userId: user.id, noteId }, 'Note deleted');
    res.status(200).json({ success: true, data: { id: noteId } });
  } catch (error) {
    next(error);
  }
}
