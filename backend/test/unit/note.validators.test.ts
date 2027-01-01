import { expect } from 'chai';
import {
  MAX_PAGE_SIZE,
  NOTE_CONTENT_MAX_LENGTH,
  NOTE_TITLE_MAX_LENGTH,
  parseCreateNote,
  parseListNotesQuery,
  parseNoteId,
  parseUpdateNote,
} from '../../src/validators/note.validators';
import { fieldErrors } from '../helpers/zod';

describe('note.validators', () => {
  describe('parseCreateNote', () => {
    it('trims the title and fills in defaults', () => {
      expect(parseCreateNote({ title: '  Groceries  ' })).to.deep.equal({
        title: 'Groceries',
        content: '',
        isPinned: false,
      });
    });

    it('accepts all three fields', () => {
      expect(parseCreateNote({ title: 'A', content: '<p>x</p>', isPinned: true })).to.deep.equal({
        title: 'A',
        content: '<p>x</p>',
        isPinned: true,
      });
    });

    it('rejects fields the client must not set: owner, id and timestamps', () => {
      for (const field of ['userId', 'user_id', 'id', 'createdAt', 'updatedAt', 'contentText']) {
        expect(
          fieldErrors(() => parseCreateNote({ title: 'A', [field]: 1 })),
          field,
        ).to.deep.equal({
          body: [`These fields cannot be set: ${field}.`],
        });
      }
    });

    it('requires a non-blank title', () => {
      expect(fieldErrors(() => parseCreateNote({}))).to.deep.equal({
        title: ['Title is required.'],
      });
      expect(fieldErrors(() => parseCreateNote({ title: '   ' }))).to.deep.equal({
        title: ['Title is required.'],
      });
    });

    it('limits title and content length', () => {
      expect(parseCreateNote({ title: 'a'.repeat(NOTE_TITLE_MAX_LENGTH) }).title).to.have.length(
        NOTE_TITLE_MAX_LENGTH,
      );
      expect(
        fieldErrors(() =>
          parseCreateNote({
            title: 'a'.repeat(NOTE_TITLE_MAX_LENGTH + 1),
            content: 'a'.repeat(NOTE_CONTENT_MAX_LENGTH + 1),
          }),
        ),
      ).to.deep.equal({
        title: ['Title must be at most 200 characters.'],
        content: ['Content must be at most 100,000 characters.'],
      });
    });

    it('rejects wrong types', () => {
      expect(
        fieldErrors(() => parseCreateNote({ title: 1, content: { html: '' }, isPinned: 'yes' })),
      ).to.deep.equal({
        title: ['Title is required.'],
        content: ['Content must be text.'],
        isPinned: ['isPinned must be true or false.'],
      });
    });

    it('rejects a body that is not an object', () => {
      expect(fieldErrors(() => parseCreateNote(['title']))).to.deep.equal({
        body: ['The request body must be a JSON object.'],
      });
    });
  });

  describe('parseUpdateNote', () => {
    it('keeps only the fields that were sent', () => {
      expect(parseUpdateNote({ isPinned: true })).to.deep.equal({ isPinned: true });
      expect(parseUpdateNote({ title: ' New ' })).to.deep.equal({ title: 'New' });
    });

    it('requires at least one field', () => {
      expect(fieldErrors(() => parseUpdateNote({}))).to.deep.equal({
        body: ['Send at least one of: title, content, isPinned.'],
      });
    });

    it('rejects owner, id and timestamp fields', () => {
      expect(fieldErrors(() => parseUpdateNote({ title: 'A', userId: 2, id: 9 }))).to.deep.equal({
        body: ['These fields cannot be set: userId, id.'],
      });
    });

    it('applies the same rules as create', () => {
      expect(fieldErrors(() => parseUpdateNote({ title: '' }))).to.deep.equal({
        title: ['Title is required.'],
      });
    });
  });

  describe('parseListNotesQuery', () => {
    it('uses sensible defaults and leaves out filters that were not sent', () => {
      expect(parseListNotesQuery({})).to.deep.equal({
        sort: 'updatedAt',
        order: 'desc',
        page: 1,
        limit: 12,
      });
    });

    it('reads every option from query-string text', () => {
      expect(
        parseListNotesQuery({
          search: '  milk ',
          pinned: 'true',
          sort: 'title',
          order: 'asc',
          page: '3',
          limit: '50',
        }),
      ).to.deep.equal({
        search: 'milk',
        pinned: true,
        sort: 'title',
        order: 'asc',
        page: 3,
        limit: 50,
      });
      expect(parseListNotesQuery({ pinned: 'false' }).pinned).to.equal(false);
    });

    it('treats an empty search as no search', () => {
      expect(parseListNotesQuery({ search: '   ' }).search).to.equal(undefined);
    });

    it('rejects invalid sort and order values', () => {
      expect(
        fieldErrors(() => parseListNotesQuery({ sort: 'password', order: 'up' })),
      ).to.deep.equal({
        sort: ['sort must be one of: updatedAt, createdAt, title.'],
        order: ['order must be "asc" or "desc".'],
      });
    });

    it(`caps the page size at ${MAX_PAGE_SIZE}`, () => {
      for (const limit of ['0', '51', '1000', '-1', '2.5', 'abc']) {
        expect(
          fieldErrors(() => parseListNotesQuery({ limit })),
          limit,
        ).to.deep.equal({
          limit: ['limit must be a whole number from 1 to 50.'],
        });
      }
    });

    it('rejects invalid page numbers', () => {
      for (const page of ['0', '-2', '1.5', 'two']) {
        expect(
          fieldErrors(() => parseListNotesQuery({ page })),
          page,
        ).to.deep.equal({
          page: ['page must be a whole number of 1 or more.'],
        });
      }
    });

    it('rejects an invalid pinned filter', () => {
      expect(fieldErrors(() => parseListNotesQuery({ pinned: 'yes' }))).to.deep.equal({
        pinned: ['pinned must be "true" or "false".'],
      });
    });

    it('rejects repeated parameters and overly long searches', () => {
      expect(fieldErrors(() => parseListNotesQuery({ search: ['a', 'b'] }))).to.deep.equal({
        search: ['search must be a single text value.'],
      });
      expect(fieldErrors(() => parseListNotesQuery({ search: 'a'.repeat(201) }))).to.deep.equal({
        search: ['search must be at most 200 characters.'],
      });
    });
  });

  describe('parseNoteId', () => {
    it('converts a valid id to a number', () => {
      expect(parseNoteId({ id: '42' })).to.equal(42);
      expect(parseNoteId({ id: '4294967295' })).to.equal(4_294_967_295);
    });

    it('rejects ids that are not positive whole numbers', () => {
      for (const id of ['abc', '0', '-1', '1.5', '01', '1e3', ' 1', '4294967296', '99999999999']) {
        expect(
          fieldErrors(() => parseNoteId({ id })),
          id,
        ).to.deep.equal({
          id: ['Note id must be a positive whole number.'],
        });
      }
    });
  });
});
