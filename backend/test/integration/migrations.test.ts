import { expect } from 'chai';
import { QueryTypes, UniqueConstraintError } from 'sequelize';
import { sequelize } from '../../src/config/database';
import { createMigrator } from '../../src/db/migrator';
import { Note, User } from '../../src/models';
import { assertSafeToReset, resetDatabase } from '../helpers/database';

interface IndexRow {
  Key_name: string;
  Column_name: string;
  Non_unique: number;
}

interface ColumnRow {
  COLUMN_NAME: string;
  IS_NULLABLE: 'YES' | 'NO';
  DATA_TYPE: string;
}

interface ForeignKeyRow {
  COLUMN_NAME: string;
  REFERENCED_TABLE_NAME: string;
  REFERENCED_COLUMN_NAME: string;
  DELETE_RULE: string;
}

async function getColumns(table: string): Promise<ColumnRow[]> {
  return sequelize.query<ColumnRow>(
    `SELECT COLUMN_NAME, IS_NULLABLE, DATA_TYPE FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :table ORDER BY ORDINAL_POSITION`,
    { type: QueryTypes.SELECT, replacements: { table } },
  );
}

async function getIndexes(table: 'users' | 'notes'): Promise<IndexRow[]> {
  return sequelize.query<IndexRow>(`SHOW INDEX FROM \`${table}\``, { type: QueryTypes.SELECT });
}

describe('database migrations', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('creates the users table with the expected columns', async () => {
    const columns = await getColumns('users');

    expect(columns.map((column) => column.COLUMN_NAME)).to.deep.equal([
      'id',
      'name',
      'email',
      'password_hash',
      'created_at',
      'updated_at',
    ]);
    expect(columns.every((column) => column.IS_NULLABLE === 'NO')).to.equal(true);
  });

  it('adds a unique index on users.email', async () => {
    const indexes = await getIndexes('users');
    const emailIndex = indexes.find((index) => index.Key_name === 'users_email_unique');

    expect(emailIndex?.Column_name).to.equal('email');
    expect(emailIndex?.Non_unique).to.equal(0);
  });

  it('creates the notes table with the expected columns', async () => {
    const columns = await getColumns('notes');

    expect(columns.map((column) => column.COLUMN_NAME)).to.deep.equal([
      'id',
      'user_id',
      'title',
      'content',
      'is_pinned',
      'created_at',
      'updated_at',
      'content_text',
    ]);
    expect(columns.find((column) => column.COLUMN_NAME === 'content')?.DATA_TYPE).to.equal(
      'mediumtext',
    );
  });

  it('indexes notes.user_id', async () => {
    const indexes = await getIndexes('notes');
    const userIndex = indexes.find((index) => index.Key_name === 'notes_user_id_idx');

    expect(userIndex?.Column_name).to.equal('user_id');
  });

  it('links notes.user_id to users.id with ON DELETE CASCADE', async () => {
    const [foreignKey] = await sequelize.query<ForeignKeyRow>(
      `SELECT k.COLUMN_NAME, k.REFERENCED_TABLE_NAME, k.REFERENCED_COLUMN_NAME, r.DELETE_RULE
       FROM information_schema.KEY_COLUMN_USAGE k
       JOIN information_schema.REFERENTIAL_CONSTRAINTS r
         ON r.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME
       WHERE k.TABLE_SCHEMA = DATABASE() AND k.TABLE_NAME = 'notes'
         AND k.REFERENCED_TABLE_NAME IS NOT NULL`,
      { type: QueryTypes.SELECT },
    );

    expect(foreignKey).to.deep.equal({
      COLUMN_NAME: 'user_id',
      REFERENCED_TABLE_NAME: 'users',
      REFERENCED_COLUMN_NAME: 'id',
      DELETE_RULE: 'CASCADE',
    });
  });

  it('rejects a duplicate email', async () => {
    await User.create({ name: 'Ada', email: 'ada@example.com', passwordHash: 'hash' });

    try {
      await User.create({ name: 'Other', email: 'ada@example.com', passwordHash: 'hash' });
      expect.fail('expected a UniqueConstraintError');
    } catch (error) {
      expect(error).to.be.instanceOf(UniqueConstraintError);
    }
  });

  it('defaults is_pinned to false and deletes notes when their user is deleted', async () => {
    const user = await User.create({ name: 'Ada', email: 'ada@example.com', passwordHash: 'h' });
    const note = await Note.create({
      userId: user.id,
      title: 'First',
      content: '<p>Hi</p>',
      contentText: 'Hi',
    });
    expect(note.isPinned).to.equal(false);

    // Delete with raw SQL so we test the database's CASCADE rule, not Sequelize's.
    await sequelize.query('DELETE FROM users WHERE id = :id', { replacements: { id: user.id } });

    expect(await Note.count()).to.equal(0);
  });

  it('records migration names without a file extension', async () => {
    const executed = await createMigrator(sequelize).executed();

    expect(executed.map((migration) => migration.name)).to.deep.equal([
      '20261230000001-create-users',
      '20261230000002-create-notes',
      '20261230000003-add-notes-content-text',
    ]);
  });

  it('fills content_text with the visible text of notes that already existed', async () => {
    assertSafeToReset();
    const migrator = createMigrator(sequelize);
    await migrator.down({ to: '20261230000003-add-notes-content-text' });

    const user = await User.create({ name: 'Ada', email: 'ada@example.com', passwordHash: 'h' });
    await sequelize.query(
      'INSERT INTO notes (user_id, title, content, created_at, updated_at) VALUES (:userId, :title, :content, NOW(), NOW())',
      {
        replacements: {
          userId: user.id,
          title: 'Old note',
          content: '<h1>Plan</h1><p>Buy <strong>milk</strong> &amp; eggs</p>',
        },
      },
    );

    await migrator.up();

    const notes = await sequelize.query<{ content_text: string }>(
      'SELECT content_text FROM notes WHERE user_id = :userId',
      { type: QueryTypes.SELECT, replacements: { userId: user.id } },
    );
    expect(notes.map((note) => note.content_text)).to.deep.equal(['Plan Buy milk & eggs']);
  });

  it('finishes the content_text migration when a failed run left the column behind', async () => {
    assertSafeToReset();
    const migrator = createMigrator(sequelize);
    await migrator.down({ to: '20261230000003-add-notes-content-text' });

    // More notes than one batch holds, so the backfill has to loop.
    const noteCount = 1201;
    const user = await User.create({ name: 'Ada', email: 'ada@example.com', passwordHash: 'h' });
    const rows = Array.from({ length: noteCount }, (_, index) => ({
      user_id: user.id,
      title: `Note ${index}`,
      content: `<p>Note <em>number</em> ${index}</p>`,
      created_at: new Date(),
      updated_at: new Date(),
    }));
    await sequelize.getQueryInterface().bulkInsert('notes', rows);

    // What a run that failed half way leaves behind: the column exists, one note is filled,
    // and the migration is not recorded as done.
    await sequelize.query('ALTER TABLE notes ADD COLUMN content_text MEDIUMTEXT NULL');
    await sequelize.query(
      "UPDATE notes SET content_text = 'Note number 0' WHERE title = 'Note 0' AND user_id = :userId",
      { replacements: { userId: user.id } },
    );

    await migrator.up();

    const notes = await sequelize.query<{ title: string; content: string; content_text: string }>(
      'SELECT title, content, content_text FROM notes WHERE user_id = :userId ORDER BY id',
      { type: QueryTypes.SELECT, replacements: { userId: user.id } },
    );
    expect(notes).to.have.length(noteCount);
    notes.forEach((note, index) => {
      expect(note.content).to.equal(`<p>Note <em>number</em> ${index}</p>`);
      expect(note.content_text).to.equal(`Note number ${index}`);
    });
    const columns = await getColumns('notes');
    expect(columns.find((column) => column.COLUMN_NAME === 'content_text')?.IS_NULLABLE).to.equal(
      'NO',
    );
    const executed = await migrator.executed();
    expect(executed.map((migration) => migration.name)).to.include(
      '20261230000003-add-notes-content-text',
    );
  });

  it('can undo every migration and apply them again', async () => {
    assertSafeToReset();
    const migrator = createMigrator(sequelize);

    await migrator.down({ to: 0 });
    const tablesAfterDown = await sequelize.getQueryInterface().showAllTables();
    expect(tablesAfterDown).to.not.include('users');
    expect(tablesAfterDown).to.not.include('notes');

    await migrator.up();
    const tablesAfterUp = await sequelize.getQueryInterface().showAllTables();
    expect(tablesAfterUp).to.include.members(['users', 'notes']);
  });
});
