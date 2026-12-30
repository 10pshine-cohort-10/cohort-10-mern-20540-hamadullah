import { DataTypes, QueryTypes } from 'sequelize';
import { htmlToText } from '../../utils/html';
import type { MigrationFn } from '../migrator';

/**
 * Adds `content_text`: the visible words of a note, without HTML tags.
 * Search uses this column so a search for "strong" does not match every bold note.
 */
export const up: MigrationFn = async ({ context: queryInterface }) => {
  await queryInterface.addColumn('notes', 'content_text', {
    type: DataTypes.TEXT('medium'),
    allowNull: true,
  });

  // Fill the new column for notes that already exist.
  const notes = await queryInterface.sequelize.query<{ id: number; content: string }>(
    'SELECT id, content FROM notes',
    { type: QueryTypes.SELECT },
  );
  for (const note of notes) {
    await queryInterface.sequelize.query('UPDATE notes SET content_text = :text WHERE id = :id', {
      replacements: { id: note.id, text: htmlToText(note.content) },
    });
  }

  await queryInterface.changeColumn('notes', 'content_text', {
    type: DataTypes.TEXT('medium'),
    allowNull: false,
  });
};

export const down: MigrationFn = async ({ context: queryInterface }) => {
  await queryInterface.removeColumn('notes', 'content_text');
};
