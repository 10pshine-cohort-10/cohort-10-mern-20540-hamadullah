import type { Extensions } from '@tiptap/core';
import { Placeholder } from '@tiptap/extensions';
import StarterKit from '@tiptap/starter-kit';
import { isSafeLinkUrl } from '../../lib/links';

/**
 * The editor's features. They match the server's HTML allowlist exactly
 * (backend/src/utils/html.ts), so nothing the toolbar makes is removed on save:
 *
 *   p, br, h1–h3, strong, em, u, s, code, pre, blockquote, ul, ol, li, hr,
 *   and a (http, https and mailto links only).
 *
 * StarterKit's other parts (undo history, drop cursor, list keys) do not create HTML.
 */
export function createEditorExtensions(placeholder: string): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: {
        protocols: ['http', 'https', 'mailto'],
        defaultProtocol: 'https',
        autolink: true,
        linkOnPaste: true,
        openOnClick: false,
        // Rejects javascript:, data: and anything else the server would strip,
        // both for typed or pasted links and for HTML already in a note.
        isAllowedUri: (url) => isSafeLinkUrl(url),
        // The same attributes the server forces on every link.
        HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer nofollow' },
      },
    }),
    Placeholder.configure({ placeholder }),
  ];
}
