import { expect } from 'chai';
import sinon from 'sinon';
import { noteRepository } from '../../src/repositories/note.repository';
import { noteService, toNoteDto } from '../../src/services/note.service';
import type { ListNotesQuery } from '../../src/services/note.types';
import { AppError } from '../../src/utils/app-error';
import { buildNote } from '../helpers/notes';

async function expectNotFound(promise: Promise<unknown>): Promise<void> {
  try {
    await promise;
    expect.fail('expected a 404');
  } catch (error) {
    expect(error).to.be.instanceOf(AppError);
    expect((error as AppError).statusCode).to.equal(404);
    expect((error as AppError).message).to.equal('Note not found.');
  }
}

const query: ListNotesQuery = { sort: 'updatedAt', order: 'desc', page: 1, limit: 10 };

describe('note.service', () => {
  afterEach(() => {
    sinon.restore();
  });

  it('toNoteDto exposes only public fields', () => {
    expect(toNoteDto(buildNote())).to.deep.equal({
      id: 11,
      title: 'Groceries',
      content: '<p>Milk</p>',
      isPinned: false,
      createdAt: new Date('2026-03-01T10:00:00Z'),
      updatedAt: new Date('2026-03-02T10:00:00Z'),
    });
  });

  describe('create', () => {
    it('sets the owner from the logged-in user and stores sanitized HTML plus plain text', async () => {
      const create = sinon.stub(noteRepository, 'create').resolves(buildNote());

      await noteService.create(7, {
        title: 'Groceries',
        content: '<p onclick="steal()">Milk <script>alert(1)</script>&amp; eggs</p>',
        isPinned: true,
      });

      expect(create.firstCall.args[0]).to.deep.equal({
        userId: 7,
        title: 'Groceries',
        isPinned: true,
        content: '<p>Milk &amp; eggs</p>',
        contentText: 'Milk & eggs',
      });
    });
  });

  describe('list', () => {
    it('passes the owner and query to the repository and builds pagination', async () => {
      const listForUser = sinon
        .stub(noteRepository, 'listForUser')
        .resolves({ rows: [], total: 25 });

      const result = await noteService.list(7, { ...query, page: 2 });

      expect(listForUser.calledOnceWithExactly(7, { ...query, page: 2 })).to.equal(true);
      expect(result.pagination).to.deep.equal({
        page: 2,
        limit: 10,
        totalItems: 25,
        totalPages: 3,
        hasNextPage: true,
        hasPreviousPage: true,
      });
    });

    it('reports no next page on the last page', async () => {
      sinon.stub(noteRepository, 'listForUser').resolves({ rows: [], total: 25 });

      const { pagination } = await noteService.list(7, { ...query, page: 3 });

      expect(pagination.hasNextPage).to.equal(false);
      expect(pagination.hasPreviousPage).to.equal(true);
    });

    it('handles a user with no notes', async () => {
      sinon.stub(noteRepository, 'listForUser').resolves({ rows: [], total: 0 });

      expect(await noteService.list(7, query)).to.deep.equal({
        notes: [],
        pagination: {
          page: 1,
          limit: 10,
          totalItems: 0,
          totalPages: 0,
          hasNextPage: false,
          hasPreviousPage: false,
        },
      });
    });
  });

  describe('get', () => {
    it('looks the note up for this owner only', async () => {
      const findForUser = sinon.stub(noteRepository, 'findForUser').resolves(buildNote());

      const note = await noteService.get(7, 11);

      expect(findForUser.calledOnceWithExactly(11, 7)).to.equal(true);
      expect(note.id).to.equal(11);
    });

    it('throws 404 when the note is missing or owned by someone else', async () => {
      sinon.stub(noteRepository, 'findForUser').resolves(null);

      await expectNotFound(noteService.get(7, 11));
    });
  });

  describe('update', () => {
    it('sanitizes new content and recomputes the plain text', async () => {
      const note = buildNote();
      sinon.stub(noteRepository, 'findForUser').resolves(note);
      const update = sinon.stub(noteRepository, 'update').resolves(note);

      await noteService.update(7, 11, {
        title: 'New',
        content: '<h1>Hi</h1><img src=x onerror=alert(1)>',
      });

      expect(update.firstCall.args[1]).to.deep.equal({
        title: 'New',
        content: '<h1>Hi</h1>',
        contentText: 'Hi',
      });
      expect(update.firstCall.args[2]).to.deep.equal({ silent: false });
    });

    it('keeps updatedAt when only the pin changes', async () => {
      const note = buildNote();
      sinon.stub(noteRepository, 'findForUser').resolves(note);
      const update = sinon.stub(noteRepository, 'update').resolves(note);

      await noteService.update(7, 11, { isPinned: true });

      expect(update.firstCall.args[1]).to.deep.equal({ isPinned: true });
      expect(update.firstCall.args[2]).to.deep.equal({ silent: true });
    });

    it('counts a content-only change as an edit', async () => {
      const note = buildNote();
      sinon.stub(noteRepository, 'findForUser').resolves(note);
      const update = sinon.stub(noteRepository, 'update').resolves(note);

      await noteService.update(7, 11, { content: '<p>x</p>', isPinned: false });

      expect(update.firstCall.args[2]).to.deep.equal({ silent: false });
    });

    it('throws 404 without updating when the note is not this user’s', async () => {
      sinon.stub(noteRepository, 'findForUser').resolves(null);
      const update = sinon.stub(noteRepository, 'update');

      await expectNotFound(noteService.update(7, 11, { title: 'Hacked' }));
      expect(update.called).to.equal(false);
    });
  });

  describe('remove', () => {
    it('deletes the note for this owner', async () => {
      const deleteForUser = sinon.stub(noteRepository, 'deleteForUser').resolves(1);

      await noteService.remove(7, 11);

      expect(deleteForUser.calledOnceWithExactly(11, 7)).to.equal(true);
    });

    it('throws 404 when nothing was deleted', async () => {
      sinon.stub(noteRepository, 'deleteForUser').resolves(0);

      await expectNotFound(noteService.remove(7, 11));
    });
  });
});
