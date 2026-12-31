import { expect } from 'chai';
import type { Express } from 'express';
import request from 'supertest';
import { createApp } from '../../src/app';
import { Note, User } from '../../src/models';
import { bodyOf, errorOf, noteOf, notePageOf } from '../helpers/api';
import { signupAndGetCookie } from '../helpers/auth';
import { resetDatabase } from '../helpers/database';

describe('notes API', () => {
  let app: Express;
  let adaCookie: string;
  let graceCookie: string;

  beforeEach(async () => {
    await resetDatabase();
    app = createApp();
    adaCookie = await signupAndGetCookie(app, { email: 'ada@example.com', name: 'Ada' });
    graceCookie = await signupAndGetCookie(app, { email: 'grace@example.com', name: 'Grace' });
  });

  async function createNote(cookie: string, body: object): Promise<number> {
    const response = await request(app)
      .post('/api/notes')
      .set('Cookie', cookie)
      .send(body)
      .expect(201);
    return noteOf(response).id;
  }

  it('tells browsers not to store notes or account details', async () => {
    const noteId = await createNote(adaCookie, { title: 'Private', content: '<p>Secret</p>' });
    const responses = [
      await request(app).get('/api/notes').set('Cookie', adaCookie),
      await request(app).get(`/api/notes/${noteId}`).set('Cookie', adaCookie),
      await request(app).get('/api/auth/me').set('Cookie', adaCookie),
    ];

    for (const response of responses) {
      expect(response.status).to.equal(200);
      expect(response.headers['cache-control']).to.equal('no-store');
    }
  });

  describe('authentication', () => {
    it('requires login for every notes route', async () => {
      const calls = [
        request(app).get('/api/notes'),
        request(app).post('/api/notes').send({ title: 'x' }),
        request(app).get('/api/notes/1'),
        request(app).patch('/api/notes/1').send({ title: 'x' }),
        request(app).delete('/api/notes/1'),
      ];
      for (const response of await Promise.all(calls)) {
        expect(response.status).to.equal(401);
        expect(errorOf(response).code).to.equal('UNAUTHENTICATED');
      }
      expect(await Note.count()).to.equal(0);
    });
  });

  describe('POST /api/notes', () => {
    it('creates a note owned by the logged-in user', async () => {
      const response = await request(app)
        .post('/api/notes')
        .set('Cookie', adaCookie)
        .send({ title: '  Groceries ', content: '<p>Milk</p>', isPinned: true });

      expect(response.status).to.equal(201);
      const note = noteOf(response);
      expect(note).to.include({ title: 'Groceries', content: '<p>Milk</p>', isPinned: true });
      expect(note).to.have.keys(['id', 'title', 'content', 'isPinned', 'createdAt', 'updatedAt']);

      const ada = await User.findOne({ where: { email: 'ada@example.com' } });
      const saved = await Note.findByPk(note.id);
      expect(saved?.userId).to.equal(ada?.id);
      expect(saved?.contentText).to.equal('Milk');
    });

    it('rejects an attempt to set the owner, id or timestamps', async () => {
      const grace = await User.findOne({ where: { email: 'grace@example.com' } });

      for (const extra of [
        { userId: grace?.id },
        { user_id: grace?.id },
        { id: 999 },
        { createdAt: '2000-01-01T00:00:00Z' },
      ]) {
        const response = await request(app)
          .post('/api/notes')
          .set('Cookie', adaCookie)
          .send({ title: 'Sneaky', ...extra });

        expect(response.status, JSON.stringify(extra)).to.equal(400);
        expect(errorOf(response).details?.[0]?.message).to.match(/^These fields cannot be set: /);
      }
      expect(await Note.count()).to.equal(0);
    });

    it('sanitizes the HTML before saving it', async () => {
      const response = await request(app)
        .post('/api/notes')
        .set('Cookie', adaCookie)
        .send({
          title: 'XSS',
          content:
            '<p onclick="steal()">Hi<script>alert(document.cookie)</script></p>' +
            '<a href="javascript:alert(1)">bad</a><a href="https://ok.example">good</a>' +
            '<img src=x onerror=alert(1)>',
        });

      const { content } = noteOf(response);
      expect(content).to.equal(
        '<p>Hi</p>' +
          // The javascript: href is removed; the forced target/rel stay but a link without href goes nowhere.
          '<a target="_blank" rel="noopener noreferrer nofollow">bad</a>' +
          '<a href="https://ok.example" target="_blank" rel="noopener noreferrer nofollow">good</a>',
      );
      expect((await Note.findByPk(noteOf(response).id))?.content).to.equal(content);
    });

    it('enforces maximum lengths', async () => {
      const response = await request(app)
        .post('/api/notes')
        .set('Cookie', adaCookie)
        .send({ title: 't'.repeat(201), content: 'c'.repeat(100_001) });

      expect(response.status).to.equal(400);
      expect(errorOf(response).details?.map((detail) => detail.field)).to.deep.equal([
        'title',
        'content',
      ]);
    });

    it('accepts the maximum lengths', async () => {
      const response = await request(app)
        .post('/api/notes')
        .set('Cookie', adaCookie)
        .send({ title: 't'.repeat(200), content: `<p>${'c'.repeat(99_993)}</p>` });

      expect(response.status).to.equal(201);
    });
  });

  describe('GET /api/notes/:id', () => {
    it('returns the owner’s note', async () => {
      const id = await createNote(adaCookie, { title: 'Mine', content: '<p>Text</p>' });

      const response = await request(app).get(`/api/notes/${id}`).set('Cookie', adaCookie);

      expect(response.status).to.equal(200);
      expect(noteOf(response)).to.include({ id, title: 'Mine', content: '<p>Text</p>' });
    });

    it('returns 404 for a note that does not exist', async () => {
      const response = await request(app).get('/api/notes/999999').set('Cookie', adaCookie);

      expect(response.status).to.equal(404);
      expect(errorOf(response)).to.deep.equal({ code: 'NOT_FOUND', message: 'Note not found.' });
    });

    it('returns 400 for invalid ids', async () => {
      for (const id of ['abc', '0', '-1', '1.5', '99999999999']) {
        const response = await request(app).get(`/api/notes/${id}`).set('Cookie', adaCookie);

        expect(response.status, id).to.equal(400);
        expect(errorOf(response).details).to.deep.equal([
          { field: 'id', message: 'Note id must be a positive whole number.' },
        ]);
      }
    });

    it('returns 400, not 500, for an id with broken percent-encoding', async () => {
      for (const method of ['get', 'patch', 'delete'] as const) {
        const response = await request(app)[method]('/api/notes/%zz').set('Cookie', adaCookie);

        expect(response.status, method).to.equal(400);
        expect(errorOf(response)).to.deep.equal({
          code: 'BAD_REQUEST',
          message: 'The request could not be processed.',
        });
      }
    });
  });

  describe("another user's note", () => {
    it('looks exactly like a missing note for get, update and delete', async () => {
      const id = await createNote(adaCookie, { title: 'Ada private', content: '<p>secret</p>' });
      const missing = await request(app).get('/api/notes/999999').set('Cookie', graceCookie);

      const get = await request(app).get(`/api/notes/${id}`).set('Cookie', graceCookie);
      const update = await request(app)
        .patch(`/api/notes/${id}`)
        .set('Cookie', graceCookie)
        .send({ title: 'Hacked', isPinned: true });
      const remove = await request(app).delete(`/api/notes/${id}`).set('Cookie', graceCookie);

      for (const response of [get, update, remove]) {
        expect(response.status).to.equal(404);
        expect(response.body).to.deep.equal(missing.body);
      }

      const saved = await Note.findByPk(id);
      expect(saved?.title).to.equal('Ada private');
      expect(saved?.isPinned).to.equal(false);
    });

    it('never appears in the other user’s list or search', async () => {
      await createNote(adaCookie, { title: 'Ada shopping' });
      await createNote(graceCookie, { title: 'Grace shopping' });

      const response = await request(app)
        .get('/api/notes?search=shopping')
        .set('Cookie', graceCookie);

      expect(notePageOf(response).notes.map((note) => note.title)).to.deep.equal([
        'Grace shopping',
      ]);
      expect(notePageOf(response).pagination.totalItems).to.equal(1);
    });
  });

  describe('PATCH /api/notes/:id', () => {
    it('updates only the fields that were sent and sanitizes content', async () => {
      const id = await createNote(adaCookie, { title: 'Old', content: '<p>Old</p>' });

      const response = await request(app)
        .patch(`/api/notes/${id}`)
        .set('Cookie', adaCookie)
        .send({ content: '<h2>New</h2><script>x()</script>' });

      expect(response.status).to.equal(200);
      expect(noteOf(response)).to.include({ title: 'Old', content: '<h2>New</h2>' });
      expect((await Note.findByPk(id))?.contentText).to.equal('New');
    });

    it('pins a note without changing updatedAt', async () => {
      const id = await createNote(adaCookie, { title: 'Pin me' });
      const before = noteOf(await request(app).get(`/api/notes/${id}`).set('Cookie', adaCookie));

      const response = await request(app)
        .patch(`/api/notes/${id}`)
        .set('Cookie', adaCookie)
        .send({ isPinned: true });

      expect(noteOf(response).isPinned).to.equal(true);
      expect(noteOf(response).updatedAt).to.equal(before.updatedAt);
    });

    it('rejects an empty update, unknown fields and an attempt to move the note', async () => {
      const id = await createNote(adaCookie, { title: 'Stay' });
      const grace = await User.findOne({ where: { email: 'grace@example.com' } });

      const empty = await request(app).patch(`/api/notes/${id}`).set('Cookie', adaCookie).send({});
      const move = await request(app)
        .patch(`/api/notes/${id}`)
        .set('Cookie', adaCookie)
        .send({ userId: grace?.id });

      expect(empty.status).to.equal(400);
      expect(move.status).to.equal(400);
      // Two problems are reported: userId is not allowed, and no allowed field was sent.
      expect(errorOf(move).details).to.deep.equal([
        { field: 'body', message: 'These fields cannot be set: userId.' },
        { field: 'body', message: 'Send at least one of: title, content, isPinned.' },
      ]);
      const ada = await User.findOne({ where: { email: 'ada@example.com' } });
      expect((await Note.findByPk(id))?.userId).to.equal(ada?.id);
    });

    it('returns 400 for an invalid id and 404 for a missing note', async () => {
      await request(app)
        .patch('/api/notes/abc')
        .set('Cookie', adaCookie)
        .send({ title: 'x' })
        .expect(400);
      await request(app)
        .patch('/api/notes/424242')
        .set('Cookie', adaCookie)
        .send({ title: 'x' })
        .expect(404);
    });
  });

  describe('DELETE /api/notes/:id', () => {
    it('deletes the note and then reports it as missing', async () => {
      const id = await createNote(adaCookie, { title: 'Bye' });

      const response = await request(app).delete(`/api/notes/${id}`).set('Cookie', adaCookie);

      expect(response.status).to.equal(200);
      expect(response.body).to.deep.equal({ success: true, data: { id } });
      expect(await Note.findByPk(id)).to.equal(null);
      await request(app).delete(`/api/notes/${id}`).set('Cookie', adaCookie).expect(404);
    });

    it('returns 400 for an invalid id', async () => {
      await request(app).delete('/api/notes/0').set('Cookie', adaCookie).expect(400);
    });
  });

  describe('GET /api/notes', () => {
    it('returns an empty first page for a user with no notes', async () => {
      const response = await request(app).get('/api/notes').set('Cookie', adaCookie);

      expect(response.status).to.equal(200);
      expect(bodyOf(response).success).to.equal(true);
      expect(notePageOf(response)).to.deep.equal({
        notes: [],
        pagination: {
          page: 1,
          limit: 12,
          totalItems: 0,
          totalPages: 0,
          hasNextPage: false,
          hasPreviousPage: false,
        },
      });
    });

    it('returns an empty list when a search matches nothing', async () => {
      await createNote(adaCookie, { title: 'Something' });

      const response = await request(app).get('/api/notes?search=zzz').set('Cookie', adaCookie);

      expect(notePageOf(response).notes).to.deep.equal([]);
      expect(notePageOf(response).pagination.totalItems).to.equal(0);
    });

    it('searches visible text, not HTML, and treats % and _ literally', async () => {
      await createNote(adaCookie, { title: 'Bold', content: '<p><strong>coffee</strong></p>' });
      await createNote(adaCookie, { title: '100% done' });
      await createNote(adaCookie, { title: '1000 things' });

      const titles = async (search: string) =>
        notePageOf(
          await request(app).get('/api/notes').query({ search }).set('Cookie', adaCookie),
        ).notes.map((note) => note.title);

      expect(await titles('coffee')).to.deep.equal(['Bold']);
      expect(await titles('strong')).to.deep.equal([]);
      expect(await titles('100%')).to.deep.equal(['100% done']);
      expect(await titles('_')).to.deep.equal([]);
    });

    it('filters by pinned and lists pinned notes first', async () => {
      await createNote(adaCookie, { title: 'A' });
      await createNote(adaCookie, { title: 'B', isPinned: true });
      await createNote(adaCookie, { title: 'C' });

      const all = await request(app)
        .get('/api/notes?sort=title&order=asc')
        .set('Cookie', adaCookie);
      const pinned = await request(app).get('/api/notes?pinned=true').set('Cookie', adaCookie);
      const unpinned = await request(app)
        .get('/api/notes?pinned=false&sort=title&order=asc')
        .set('Cookie', adaCookie);

      expect(notePageOf(all).notes.map((note) => note.title)).to.deep.equal(['B', 'A', 'C']);
      expect(notePageOf(pinned).notes.map((note) => note.title)).to.deep.equal(['B']);
      expect(notePageOf(unpinned).notes.map((note) => note.title)).to.deep.equal(['A', 'C']);
    });

    it('returns excerpts in list items, not HTML', async () => {
      await createNote(adaCookie, { title: 'T', content: '<h1>Heading</h1><p>Body</p>' });

      const { notes } = notePageOf(await request(app).get('/api/notes').set('Cookie', adaCookie));

      expect(notes).to.have.length(1);
      const [item] = notes;
      expect(item.excerpt).to.equal('Heading Body');
      expect(item).to.not.have.property('content');
    });

    it('paginates up to the last page and returns an empty page after it', async () => {
      for (const title of ['n1', 'n2', 'n3', 'n4', 'n5']) {
        await createNote(adaCookie, { title });
      }
      const page = async (number: number) =>
        notePageOf(
          await request(app)
            .get(`/api/notes?sort=title&order=asc&limit=2&page=${number}`)
            .set('Cookie', adaCookie),
        );

      const last = await page(3);
      expect(last.notes.map((note) => note.title)).to.deep.equal(['n5']);
      expect(last.pagination).to.deep.equal({
        page: 3,
        limit: 2,
        totalItems: 5,
        totalPages: 3,
        hasNextPage: false,
        hasPreviousPage: true,
      });
      expect((await page(1)).pagination.hasPreviousPage).to.equal(false);
      const beyond = await page(4);
      expect(beyond.notes).to.deep.equal([]);
      expect(beyond.pagination.totalPages).to.equal(3);
    });

    it('rejects invalid sort, order, page, limit and pinned values', async () => {
      const cases: [string, string][] = [
        ['sort=password_hash', 'sort'],
        ['order=sideways', 'order'],
        ['page=0', 'page'],
        ['limit=51', 'limit'],
        ['limit=0', 'limit'],
        ['pinned=maybe', 'pinned'],
        ['sort=title&sort=createdAt', 'sort'],
      ];
      for (const [queryString, field] of cases) {
        const response = await request(app)
          .get(`/api/notes?${queryString}`)
          .set('Cookie', adaCookie);

        expect(response.status, queryString).to.equal(400);
        expect(errorOf(response).code).to.equal('VALIDATION_ERROR');
        expect(errorOf(response).details?.[0]?.field, queryString).to.equal(field);
      }
    });

    it('allows the maximum page size of 50', async () => {
      const response = await request(app).get('/api/notes?limit=50').set('Cookie', adaCookie);

      expect(notePageOf(response).pagination.limit).to.equal(50);
    });
  });

  it('deletes a user’s notes when the user is deleted (cascade)', async () => {
    await createNote(adaCookie, { title: 'One' });
    await createNote(adaCookie, { title: 'Two' });
    await createNote(graceCookie, { title: 'Grace' });

    await User.destroy({ where: { email: 'ada@example.com' } });

    expect(await Note.count()).to.equal(1);
  });
});
