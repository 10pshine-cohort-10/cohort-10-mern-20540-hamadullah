import { Router } from 'express';
import {
  createNote,
  deleteNote,
  getNote,
  listNotes,
  updateNote,
} from '../controllers/note.controller';
import { authenticate } from '../middlewares/authenticate';

/** Every notes route requires a logged-in user. */
export const noteRouter = Router();

noteRouter.use(authenticate);
noteRouter.get('/', listNotes);
noteRouter.post('/', createNote);
noteRouter.get('/:id', getNote);
noteRouter.patch('/:id', updateNote);
noteRouter.delete('/:id', deleteNote);
