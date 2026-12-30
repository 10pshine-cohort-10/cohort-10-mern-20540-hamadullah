import {
  clearDraft,
  clearDrafts,
  hasDrafts,
  pauseDraftSaving,
  readDraft,
  resumeDraftSaving,
  saveDraft,
} from './drafts';

describe('drafts', () => {
  it('saves and reads a draft per user and note, in sessionStorage only', () => {
    saveDraft(1, 7, { title: 'Trip', content: '<p>Pack</p>' });

    expect(readDraft(1, 7)).toMatchObject({ title: 'Trip', content: '<p>Pack</p>' });
    expect(readDraft(1, 7)?.savedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(readDraft(2, 7)).toBeNull();
    expect(readDraft(1, 'new')).toBeNull();
    expect(window.localStorage).toHaveLength(0);
  });

  it('clears one draft', () => {
    saveDraft(1, 'new', { title: 'A', content: '' });
    clearDraft(1, 'new');
    expect(readDraft(1, 'new')).toBeNull();
    expect(hasDrafts()).toBe(false);
  });

  it('clears every draft, or every draft of other users', () => {
    saveDraft(1, 1, { title: 'mine', content: '' });
    saveDraft(2, 1, { title: 'theirs', content: '' });
    window.sessionStorage.setItem('unrelated', 'kept');

    clearDrafts(1);
    expect(readDraft(1, 1)).not.toBeNull();
    expect(readDraft(2, 1)).toBeNull();

    clearDrafts();
    expect(hasDrafts()).toBe(false);
    expect(window.sessionStorage.getItem('unrelated')).toBe('kept');
  });

  it('ignores a damaged draft', () => {
    window.sessionStorage.setItem('notes-draft:1:3', '{not json');
    window.sessionStorage.setItem('notes-draft:1:4', JSON.stringify({ title: 5 }));
    expect(readDraft(1, 3)).toBeNull();
    expect(readDraft(1, 4)).toBeNull();
  });

  it('keeps working when the browser blocks storage', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    const spies = [
      jest.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked),
      jest.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked),
      jest.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked),
      jest.spyOn(Storage.prototype, 'key').mockImplementation(blocked),
    ];

    expect(() => {
      saveDraft(1, 1, { title: 'x', content: '' });
      clearDraft(1, 1);
      clearDrafts();
    }).not.toThrow();
    expect(readDraft(1, 1)).toBeNull();
    expect(hasDrafts()).toBe(false);

    spies.forEach((spy) => {
      spy.mockRestore();
    });
  });

  it('ignores saves while paused (after logout) until saving is resumed', () => {
    pauseDraftSaving();
    saveDraft(1, 'new', { title: 'Written during logout', content: '' });
    expect(readDraft(1, 'new')).toBeNull();

    resumeDraftSaving();
    saveDraft(1, 'new', { title: 'After the next login', content: '' });
    expect(readDraft(1, 'new')?.title).toBe('After the next login');
  });
});
