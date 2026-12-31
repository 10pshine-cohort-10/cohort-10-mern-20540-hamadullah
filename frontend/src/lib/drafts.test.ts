import { clearDraft, clearDrafts, hasDrafts, readDraft, saveDraft, setDraftOwner } from './drafts';

describe('drafts', () => {
  beforeEach(() => {
    setDraftOwner(1);
  });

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
    setDraftOwner(2);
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

  it("writes only the logged-in user's drafts, and none while nobody is logged in", () => {
    // Logged out: an editor closing because of the logout must not keep its text.
    setDraftOwner(null);
    saveDraft(1, 'new', { title: 'Written during logout', content: '' });
    expect(readDraft(1, 'new')).toBeNull();

    // Another account took over: the old user's editor must not write its text back.
    setDraftOwner(2);
    saveDraft(1, 'new', { title: 'Written by the old user', content: '' });
    expect(readDraft(1, 'new')).toBeNull();

    setDraftOwner(1);
    saveDraft(1, 'new', { title: 'After the next login', content: '' });
    expect(readDraft(1, 'new')?.title).toBe('After the next login');
  });
});
