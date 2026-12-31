import '@testing-library/jest-dom';
import { cleanup, configure } from '@testing-library/react';

/*
 * findBy* and waitFor give up after 1 second by default. Pages and the editor are loaded
 * on demand, which can take longer when all test files run at once on a busy laptop.
 * Waiting longer changes nothing a test checks: a correct page still appears, and a
 * missing one still fails.
 */
configure({ asyncUtilTimeout: 3000 });

/** Tests can set this to pretend the operating system prefers dark mode. */
export const systemPreference = { dark: false };

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: query === '(prefers-color-scheme: dark)' && systemPreference.dark,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  }),
});

// jsdom does not scroll; the dashboard scrolls to the top when the page changes.
Object.defineProperty(window, 'scrollTo', { writable: true, value: () => undefined });

// jsdom has no layout. ProseMirror (the TipTap editor) asks for positions when it
// scrolls the cursor into view, so these give it empty boxes instead of crashing.
const emptyRect = (): DOMRect => ({
  x: 0,
  y: 0,
  width: 0,
  height: 0,
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
  toJSON: () => ({}),
});
const emptyRectList = (): DOMRectList => {
  const list: DOMRect[] & { item: (index: number) => DOMRect | null } = Object.assign([], {
    item: () => null,
  });
  return list;
};
Range.prototype.getBoundingClientRect = emptyRect;
Range.prototype.getClientRects = emptyRectList;
Element.prototype.getClientRects = emptyRectList;
document.elementFromPoint = () => null;

afterEach(() => {
  // Unmount first: an open editor writes its draft as it closes, and that must not
  // leak into the next test.
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
  delete document.documentElement.dataset.theme;
  systemPreference.dark = false;
});
