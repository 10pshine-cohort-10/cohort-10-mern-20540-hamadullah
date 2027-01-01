import { DataTypes, QueryTypes } from 'sequelize';
import { htmlToText } from '../../utils/html';
import type { MigrationFn } from '../migrator';

/** How many notes are read and filled at a time, so memory use stays small. */
const BATCH_SIZE = 500;

/**
 * Adds `content_text`: the visible words of a note, without HTML tags.
 * Search uses this column so a search for "strong" does not match every bold note.
 *
 * MySQL cannot undo `ADD COLUMN` inside a transaction, so this migration is written to be
 * run again after a failure: it adds the column only if it is missing, fills only the notes
 * that are still empty, and never touches `content`.
 */
export const up: MigrationFn = async ({ context: queryInterface }) => {
  const columns = await queryInterface.describeTable('notes');
  if (!('content_text' in columns)) {
    await queryInterface.addColumn('notes', 'content_text', {
      type: DataTypes.TEXT('medium'),
      allowNull: true,
    });
  }

  // Fill the column for notes that already exist, one batch at a time.
  let lastId = 0;
  for (;;) {
    const notes = await queryInterface.sequelize.query<{ id: number; content: string }>(
      `SELECT id, content FROM notes
       WHERE content_text IS NULL AND id > :lastId ORDER BY id LIMIT :limit`,
      { type: QueryTypes.SELECT, replacements: { lastId, limit: BATCH_SIZE } },
    );
    if (notes.length === 0) {
      break;
    }
    for (const note of notes) {
      await queryInterface.sequelize.query('UPDATE notes SET content_text = :text WHERE id = :id', {
        replacements: { id: note.id, text: htmlToText(note.content) },
      });
    }
    lastId = notes[notes.length - 1].id;
  }

  await queryInterface.changeColumn('notes', 'content_text', {
    type: DataTypes.TEXT('medium'),
    allowNull: false,
  });
};

export const down: MigrationFn = async ({ context: queryInterface }) => {
  await queryInterface.removeColumn('notes', 'content_text');
};
