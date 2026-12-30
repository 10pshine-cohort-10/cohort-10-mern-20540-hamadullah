import { Note, User } from '../../src/models';
import { htmlToText } from '../../src/utils/html';

/** Builds an unsaved Note model instance, for unit tests that stub the repository. */
export function buildNote(fields: Partial<Note> = {}): Note {
  return Note.build({
    id: 11,
    userId: 7,
    title: 'Groceries',
    content: '<p>Milk</p>',
    contentText: 'Milk',
    isPinned: false,
    createdAt: new Date('2026-03-01T10:00:00Z'),
    updatedAt: new Date('2026-03-02T10:00:00Z'),
    ...fields,
  });
}

let emailCounter = 0;

/** Saves a user directly in the test database. */
export async function insertUser(name = 'Owner'): Promise<User> {
  emailCounter += 1;
  return User.create({ name, email: `user${emailCounter}@example.com`, passwordHash: 'hash' });
}

/** Saves a note directly in the test database (bypassing the API). */
export async function insertNote(
  userId: number,
  fields: Partial<{ title: string; content: string; contentText: string; isPinned: boolean }> = {},
): Promise<Note> {
  const content = fields.content ?? '';
  return Note.create({
    userId,
    title: fields.title ?? 'Untitled',
    content,
    contentText: fields.contentText ?? htmlToText(content),
    isPinned: fields.isPinned ?? false,
  });
}
