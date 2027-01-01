import { expect } from 'chai';
import sinon from 'sinon';
import {
  createNote,
  deleteNote,
  getNote,
  listNotes,
  updateNote,
} from '../../src/controllers/note.controller';
import { toPublicUser } from '../../src/services/auth.service';
import { noteService, toNoteDto } from '../../src/services/note.service';
import { AppError } from '../../src/utils/app-error';
import { createNext, createRequest, createResponse, createSilentLogger } from '../helpers/http';
import { buildNote } from '../helpers/notes';
import { buildUser } from '../helpers/users';

describe('note.controller', () => {
  const user = toPublicUser(buildUser({ id: 7 }));
  const note = toNoteDto(buildNote());

  afterEach(() => {
    sinon.restore();
  });

  function setup(fields: { body?: unknown; params?: Record<string, string>; query?: object } = {}) {
    const log = createSilentLogger();
    const info = sinon.spy(log, 'info');
    const req = createRequest({ user, log, params: fields.params ?? {}, body: fields.body });
    // Express 5 defines req.query as a getter, so it is set like this in tests.
    Object.defineProperty(req, 'query', { value: fields.query ?? {} });
    return { req, ...createResponse(), info, next: createNext() };
  }

  it('createNote uses the logged-in user as owner and returns 201', async () => {
    const create = sinon.stub(noteService, 'create').resolves(note);
    const { req, res, status, json, info, next } = setup({ body: { title: 'Groceries' } });

    await createNote(req, res, next);

    expect(create.calledOnceWithExactly(7, { title: 'Groceries', content: '', isPinned: false })).to
      .be.true;
    expect(status.calledOnceWithExactly(201)).to.equal(true);
    expect(json.firstCall.args[0]).to.deep.equal({ success: true, data: { note } });
    expect(info.firstCall.args[0]).to.deep.equal({ event: 'note.created', userId: 7, noteId: 11 });
  });

  it('createNote rejects a body that tries to set the owner', async () => {
    const create = sinon.stub(noteService, 'create');
    const { req, res, next } = setup({ body: { title: 'x', userId: 99 } });

    await createNote(req, res, next);

    expect(create.called).to.equal(false);
    expect(next.calledOnce).to.equal(true);
  });

  it('listNotes passes the parsed query and returns the page', async () => {
    const page = {
      notes: [],
      pagination: {
        page: 2,
        limit: 5,
        totalItems: 0,
        totalPages: 0,
        hasNextPage: false,
        hasPreviousPage: true,
      },
    };
    const list = sinon.stub(noteService, 'list').resolves(page);
    const { req, res, json, next } = setup({ query: { page: '2', limit: '5', sort: 'title' } });

    await listNotes(req, res, next);

    expect(list.firstCall.args).to.deep.equal([
      7,
      { sort: 'title', order: 'desc', page: 2, limit: 5 },
    ]);
    expect(json.firstCall.args[0]).to.deep.equal({ success: true, data: page });
  });

  it('listNotes rejects an invalid sort value', async () => {
    const list = sinon.stub(noteService, 'list');
    const { req, res, next } = setup({ query: { sort: 'passwordHash' } });

    await listNotes(req, res, next);

    expect(list.called).to.equal(false);
    expect(next.calledOnce).to.equal(true);
  });

  it('getNote returns the note', async () => {
    const get = sinon.stub(noteService, 'get').resolves(note);
    const { req, res, status, json, next } = setup({ params: { id: '11' } });

    await getNote(req, res, next);

    expect(get.calledOnceWithExactly(7, 11)).to.equal(true);
    expect(status.calledOnceWithExactly(200)).to.equal(true);
    expect(json.firstCall.args[0]).to.deep.equal({ success: true, data: { note } });
  });

  it('getNote passes a 404 from the service to next()', async () => {
    const notFound = new AppError(404, 'NOT_FOUND', 'Note not found.');
    sinon.stub(noteService, 'get').rejects(notFound);
    const { req, res, next } = setup({ params: { id: '11' } });

    await getNote(req, res, next);

    expect(next.calledOnceWithExactly(notFound)).to.equal(true);
  });

  it('getNote rejects an invalid id without calling the service', async () => {
    const get = sinon.stub(noteService, 'get');
    const { req, res, next } = setup({ params: { id: 'abc' } });

    await getNote(req, res, next);

    expect(get.called).to.equal(false);
    expect(next.calledOnce).to.equal(true);
  });

  it('updateNote logs the changed field names but not their values', async () => {
    const update = sinon.stub(noteService, 'update').resolves(note);
    const { req, res, json, info, next } = setup({
      params: { id: '11' },
      body: { title: 'Secret plans', isPinned: true },
    });

    await updateNote(req, res, next);

    expect(update.calledOnceWithExactly(7, 11, { title: 'Secret plans', isPinned: true })).to.equal(
      true,
    );
    expect(json.firstCall.args[0]).to.deep.equal({ success: true, data: { note } });
    expect(info.firstCall.args[0]).to.deep.equal({
      event: 'note.updated',
      userId: 7,
      noteId: 11,
      fields: ['title', 'isPinned'],
    });
  });

  it('deleteNote returns the deleted id', async () => {
    const remove = sinon.stub(noteService, 'remove').resolves();
    const { req, res, json, info, next } = setup({ params: { id: '11' } });

    await deleteNote(req, res, next);

    expect(remove.calledOnceWithExactly(7, 11)).to.equal(true);
    expect(json.firstCall.args[0]).to.deep.equal({ success: true, data: { id: 11 } });
    expect(info.firstCall.args[0]).to.deep.equal({ event: 'note.deleted', userId: 7, noteId: 11 });
  });

  it('every handler returns 401 if authenticate did not run', async () => {
    for (const handler of [createNote, listNotes, getNote, updateNote, deleteNote]) {
      const { res, next } = setup();
      const req = createRequest({ log: createSilentLogger(), params: { id: '1' } });

      await handler(req, res, next);

      expect((next.firstCall.args[0] as AppError).statusCode, handler.name).to.equal(401);
    }
  });
});
