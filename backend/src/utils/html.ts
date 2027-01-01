import { Parser } from 'htmlparser2';
import sanitizeHtml from 'sanitize-html';

/**
 * The only HTML the note editor produces: paragraphs, headings, bold, italic,
 * underline, strikethrough, lists, quotes, code and links.
 * Everything else (script, style, iframe, img, forms, ...) is removed.
 */
const ALLOWED_TAGS = [
  'p',
  'br',
  'h1',
  'h2',
  'h3',
  'strong',
  'em',
  'u',
  's',
  'code',
  'pre',
  'blockquote',
  'ul',
  'ol',
  'li',
  'a',
  'hr',
];

const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: ALLOWED_TAGS,
  // No `style`, `class` or `on*` attributes anywhere. Links keep only safe attributes.
  allowedAttributes: {
    a: ['href', 'target', 'rel'],
    ol: ['start'],
  },
  // Blocks javascript:, data:, vbscript: and every other scheme.
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesAppliedToAttributes: ['href'],
  allowProtocolRelative: false,
  // Remove disallowed tags but keep their text, except for script/style/etc. which vanish.
  disallowedTagsMode: 'discard',
  transformTags: {
    // Links open in a new tab and cannot control the page that opened them.
    a: sanitizeHtml.simpleTransform('a', {
      target: '_blank',
      rel: 'noopener noreferrer nofollow',
    }),
  },
};

/** Cleans editor HTML so it is safe to store and display. */
export function sanitizeNoteHtml(html: string): string {
  return sanitizeHtml(html, SANITIZE_OPTIONS);
}

/** Tags that start a new line of text, so "<p>a</p><p>b</p>" becomes "a b", not "ab". */
const BLOCK_TAGS = new Set([
  'p',
  'br',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'li',
  'blockquote',
  'pre',
  'hr',
  'div',
  'ul',
  'ol',
]);

/**
 * The text a reader sees: no tags, entities decoded (&amp; -> &), whitespace collapsed.
 * Stored next to the HTML so search matches words, not tag names like "strong".
 */
export function htmlToText(html: string): string {
  const parts: string[] = [];
  const addSpaceForBlock = (name: string): void => {
    if (BLOCK_TAGS.has(name)) {
      parts.push(' ');
    }
  };
  const parser = new Parser(
    {
      ontext: (text) => parts.push(text),
      onopentag: addSpaceForBlock,
      onclosetag: addSpaceForBlock,
    },
    { decodeEntities: true },
  );
  parser.write(html);
  parser.end();
  return parts.join('').replace(/\s+/g, ' ').trim();
}

/**
 * Escapes the characters that are special in SQL LIKE patterns,
 * so searching for "50%" or "my_file" matches those exact characters.
 */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}
