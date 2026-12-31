/**
 * Unsaved editor text, kept so a session that expires mid-edit does not lose work.
 *
 * - Stored in sessionStorage: only this browser tab can read it, and it disappears
 *   when the tab is closed. It never holds the login token.
 * - Keyed by user id, so one person's draft is never shown to another.
 * - Removed when the note is saved or discarded, and all drafts are removed on logout.
 */
const PREFIX = 'notes-draft:';

export interface Draft {
  title: string;
  content: string;
  /** When the draft was written (ISO string). */
  savedAt: string;
}

/** "new" for a note that has not been created yet. */
export type DraftNoteKey = number | 'new';

function keyFor(userId: number, note: DraftNoteKey): string {
  return `${PREFIX}${userId}:${note}`;
}

function draftKeys(): string[] {
  const keys: string[] = [];
  try {
    for (let index = 0; index < sessionStorage.length; index += 1) {
      const key = sessionStorage.key(index);
      if (key?.startsWith(PREFIX)) {
        keys.push(key);
      }
    }
  } catch {
    // Storage can be unavailable (e.g. blocked by the browser); then there are no drafts.
  }
  return keys;
}

function isDraft(value: unknown): value is Draft {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const draft = value as Record<string, unknown>;
  return (
    typeof draft.title === 'string' &&
    typeof draft.content === 'string' &&
    typeof draft.savedAt === 'string'
  );
}

/**
 * The logged-in user whose drafts may be written, or null when nobody is logged in.
 * An editor that closes because of a logout, or because another account took over the
 * session, tries to keep its text; that write is ignored, so no draft outlives its session.
 * After an expired session the owner stays the same, so the expiring editor's text is kept.
 */
let owner: number | null = null;

export function setDraftOwner(userId: number | null): void {
  owner = userId;
}

export function saveDraft(userId: number, note: DraftNoteKey, draft: Omit<Draft, 'savedAt'>): void {
  if (userId !== owner) {
    return;
  }
  try {
    const value: Draft = { ...draft, savedAt: new Date().toISOString() };
    sessionStorage.setItem(keyFor(userId, note), JSON.stringify(value));
  } catch {
    // Full or blocked storage: the editor still works, only the backup is skipped.
  }
}

export function readDraft(userId: number, note: DraftNoteKey): Draft | null {
  try {
    const raw = sessionStorage.getItem(keyFor(userId, note));
    if (raw === null) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    return isDraft(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function clearDraft(userId: number, note: DraftNoteKey): void {
  try {
    sessionStorage.removeItem(keyFor(userId, note));
  } catch {
    // Nothing to clear.
  }
}

/** Removes every draft, or every draft that does not belong to `keepUserId`. */
export function clearDrafts(keepUserId?: number): void {
  const keep = keepUserId === undefined ? null : `${PREFIX}${keepUserId}:`;
  for (const key of draftKeys()) {
    if (keep === null || !key.startsWith(keep)) {
      try {
        sessionStorage.removeItem(key);
      } catch {
        // Ignore: storage became unavailable.
      }
    }
  }
}

/** True if this tab holds at least one unsaved draft. */
export function hasDrafts(): boolean {
  return draftKeys().length > 0;
}
