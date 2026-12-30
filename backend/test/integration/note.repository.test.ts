import { expect } from 'chai';
import { sequelize } from '../../src/config/database';
import { Note } from '../../src/models';
import { EXCERPT_LENGTH, noteRepository } from '../../src/repositories/note.repository';
import type { ListNotesQuery } from '../../src/services/note.types';
import { resetDatabase } from '../helpers/database';
import { insertNote, insertUser } from '../helpers/notes';

const defaults: ListNotesQuery = { sort: 'updatedAt', order: 'desc', page: 1, limit: 50 };

async function titlesFor(userId: number, query: Partial<ListNotesQuery> = {}): Promise<string[]> {
  const { rows } = await noteRepository.listForUser(userId, { ...defaults, ...query });
  return rows.map((row) => row.title);
}

/** Sets created_at/updated_at directly so ordering tests do not depend on timing. */
async function setDates(note: Note, createdAt: string, updatedAt: string): Promise<void> {
  await sequelize.query(
    'UPDATE notes SET created_at = :createdAt, updated_at = :updatedAt WHERE id = :id',
    {
      replacements: { id: note.id, createdAt, updatedAt },
    },
  );
}

describe('note.repository (database)', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  describe('ownership', () => {
    it('finds, updates and deletes a note only for its owner', async () => {
      const owner = await insertUser('Owner');
      const intruder = await insertUser('Intruder');
      const note = await insertNote(owner.id, { title: 'Private' });

      expect((await noteRepository.findForUser(note.id, owner.id))?.title).to.equal('Private');
      expect(await noteRepository.findForUser(note.id, intruder.id)).to.equal(null);
      expect(await noteRepository.deleteForUser(note.id, intruder.id)).to.equal(0);
      expect(await Note.count()).to.equal(1);
      expect(await noteRepository.deleteForUser(note.id, owner.id)).to.equal(1);
      expect(await Note.count()).to.equal(0);
    });

    it('lists only the user’s own notes', async () => {
      const ada = await insertUser('Ada');
      const grace = await insertUser('Grace');
      await insertNote(ada.id, { title: 'Ada note' });
      await insertNote(grace.id, { title: 'Grace note' });

      expect(await titlesFor(ada.id)).to.deep.equal(['Ada note']);
      expect(await titlesFor(grace.id, { search: 'note' })).to.deep.equal(['Grace note']);
    });
  });

  describe('search', () => {
    it('matches the title or the visible text, ignoring letter case', async () => {
      const user = await insertUser();
      await insertNote(user.id, { title: 'Shopping LIST' });
      await insertNote(user.id, { title: 'Ideas', content: '<p>Make a <em>list</em> app</p>' });
      await insertNote(user.id, { title: 'Other', content: '<p>nothing here</p>' });

      expect((await titlesFor(user.id, { search: 'list' })).sort()).to.deep.equal([
        'Ideas',
        'Shopping LIST',
      ]);
    });

    it('does not match HTML tag names or attributes', async () => {
      const user = await insertUser();
      await insertNote(user.id, {
        title: 'Formatted',
        content: '<p><strong>Bold</strong> <a href="https://example.com">link</a></p>',
      });

      expect(await titlesFor(user.id, { search: 'strong' })).to.deep.equal([]);
      expect(await titlesFor(user.id, { search: 'href' })).to.deep.equal([]);
      expect(await titlesFor(user.id, { search: 'example.com' })).to.deep.equal([]);
      expect(await titlesFor(user.id, { search: 'Bold link' })).to.deep.equal(['Formatted']);
    });

    it('finds decoded entities as the reader sees them', async () => {
      const user = await insertUser();
      await insertNote(user.id, { title: 'T', content: '<p>Tom &amp; Jerry</p>' });

      expect(await titlesFor(user.id, { search: 'Tom & Jerry' })).to.deep.equal(['T']);
      expect(await titlesFor(user.id, { search: 'amp' })).to.deep.equal([]);
    });

    it('treats % and _ as normal characters, not wildcards', async () => {
      const user = await insertUser();
      await insertNote(user.id, { title: '50% discount' });
      await insertNote(user.id, { title: '500 apples' });
      await insertNote(user.id, { title: 'my_file' });
      await insertNote(user.id, { title: 'myXfile' });
      await insertNote(user.id, { title: 'back\\slash' });

      expect(await titlesFor(user.id, { search: '50%' })).to.deep.equal(['50% discount']);
      expect(await titlesFor(user.id, { search: '%' })).to.deep.equal(['50% discount']);
      expect(await titlesFor(user.id, { search: 'my_file' })).to.deep.equal(['my_file']);
      expect(await titlesFor(user.id, { search: '_' })).to.deep.equal(['my_file']);
      expect(await titlesFor(user.id, { search: 'k\\s' })).to.deep.equal(['back\\slash']);
    });

    it('is safe against SQL injection in the search text', async () => {
      const user = await insertUser();
      await insertNote(user.id, { title: 'Only note' });

      expect(await titlesFor(user.id, { search: "' OR '1'='1" })).to.deep.equal([]);
      expect(await Note.count()).to.equal(1);
    });
  });

  describe('filtering, sorting and pagination', () => {
    it('filters by pinned state', async () => {
      const user = await insertUser();
      await insertNote(user.id, { title: 'Pinned', isPinned: true });
      await insertNote(user.id, { title: 'Normal' });

      expect(await titlesFor(user.id, { pinned: true })).to.deep.equal(['Pinned']);
      expect(await titlesFor(user.id, { pinned: false })).to.deep.equal(['Normal']);
    });

    it('puts pinned notes first, then applies the chosen sort', async () => {
      const user = await insertUser();
      const banana = await insertNote(user.id, { title: 'banana' });
      const apple = await insertNote(user.id, { title: 'Apple' });
      const cherry = await insertNote(user.id, { title: 'cherry', isPinned: true });
      await setDates(banana, '2026-01-01 10:00:00', '2026-01-05 10:00:00');
      await setDates(apple, '2026-01-02 10:00:00', '2026-01-03 10:00:00');
      await setDates(cherry, '2026-01-03 10:00:00', '2026-01-01 10:00:00');

      expect(await titlesFor(user.id)).to.deep.equal(['cherry', 'banana', 'Apple']);
      expect(await titlesFor(user.id, { sort: 'updatedAt', order: 'asc' })).to.deep.equal([
        'cherry',
        'Apple',
        'banana',
      ]);
      expect(await titlesFor(user.id, { sort: 'createdAt', order: 'desc' })).to.deep.equal([
        'cherry',
        'Apple',
        'banana',
      ]);
      // Title sorting ignores letter case.
      expect(await titlesFor(user.id, { sort: 'title', order: 'asc' })).to.deep.equal([
        'cherry',
        'Apple',
        'banana',
      ]);
    });

    it('splits results into pages, with a shorter last page and empty pages beyond it', async () => {
      const user = await insertUser();
      for (let index = 1; index <= 5; index += 1) {
        await insertNote(user.id, { title: `Note ${index}` });
      }
      const page = (number: number) =>
        noteRepository.listForUser(user.id, {
          ...defaults,
          sort: 'title',
          order: 'asc',
          limit: 2,
          page: number,
        });

      expect((await page(1)).rows.map((row) => row.title)).to.deep.equal(['Note 1', 'Note 2']);
      expect((await page(2)).rows.map((row) => row.title)).to.deep.equal(['Note 3', 'Note 4']);
      const last = await page(3);
      expect(last.rows.map((row) => row.title)).to.deep.equal(['Note 5']);
      expect(last.total).to.equal(5);
      const beyond = await page(4);
      expect(beyond.rows).to.deep.equal([]);
      expect(beyond.total).to.equal(5);
    });

    it('keeps a stable order when sort values are equal', async () => {
      const user = await insertUser();
      const notes = [];
      for (let index = 0; index < 4; index += 1) {
        notes.push(await insertNote(user.id, { title: 'Same' }));
      }
      for (const note of notes) {
        await setDates(note, '2026-01-01 10:00:00', '2026-01-01 10:00:00');
      }

      const { rows } = await noteRepository.listForUser(user.id, defaults);

      expect(rows.map((row) => row.id)).to.deep.equal(notes.map((note) => note.id).reverse());
    });
  });

  describe('list items', () => {
    it('return a plain-text excerpt instead of the HTML content', async () => {
      const user = await insertUser();
      const longText = 'word '.repeat(100).trim();
      await insertNote(user.id, { title: 'Long', content: `<p><strong>${longText}</strong></p>` });

      const { rows } = await noteRepository.listForUser(user.id, defaults);
      expect(rows).to.have.length(1);
      const [row] = rows;

      expect(row.excerpt).to.equal(longText.slice(0, EXCERPT_LENGTH));
      expect(row).to.not.have.property('content');
      expect(row.isPinned).to.equal(false);
      expect(row.createdAt).to.be.instanceOf(Date);
    });

    it('return an empty excerpt for an empty note', async () => {
      const user = await insertUser();
      await insertNote(user.id, { title: 'Empty' });

      const { rows } = await noteRepository.listForUser(user.id, defaults);

      expect(rows[0]?.excerpt).to.equal('');
    });
  });

  it('update with silent: true keeps updated_at', async () => {
    const user = await insertUser();
    const note = await insertNote(user.id, { title: 'T' });
    await setDates(note, '2026-01-01 10:00:00', '2026-01-01 10:00:00');
    await note.reload();

    const pinned = await noteRepository.update(note, { isPinned: true }, { silent: true });
    expect(pinned.isPinned).to.equal(true);
    expect((await Note.findByPk(note.id))?.updatedAt.toISOString()).to.equal(
      note.updatedAt.toISOString(),
    );

    await noteRepository.update(note, { title: 'Edited' }, { silent: false });
    expect((await Note.findByPk(note.id))?.updatedAt.getTime()).to.be.greaterThan(
      new Date('2026-01-02').getTime(),
    );
  });
});
