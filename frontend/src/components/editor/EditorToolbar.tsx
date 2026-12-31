import type { Editor } from '@tiptap/core';
import { useEditorState } from '@tiptap/react';
import {
  Bold,
  Code,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  Link,
  List,
  ListOrdered,
  Minus,
  Redo2,
  SquareCode,
  Strikethrough,
  TextQuote,
  Underline,
  Undo2,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import type { KeyboardEvent, ReactElement } from 'react';
import { cn } from '../../lib/cn';

interface ToolbarState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  h1: boolean;
  h2: boolean;
  h3: boolean;
  bulletList: boolean;
  orderedList: boolean;
  blockquote: boolean;
  code: boolean;
  codeBlock: boolean;
  link: boolean;
  canUndo: boolean;
  canRedo: boolean;
}

interface ToolbarButton {
  label: string;
  icon: LucideIcon;
  /** Shown in the tooltip, e.g. "Ctrl+B". */
  shortcut: string;
  /** For aria-keyshortcuts, e.g. "Control+B". */
  keys: string;
  /** Which part of the state says the button is "on". Undefined for plain actions. */
  active?: keyof ToolbarState;
  /** Which part of the state says the button can be used right now. */
  enabled?: keyof ToolbarState;
  run: (editor: Editor) => void;
}

/** Ctrl on Windows and Linux, ⌘ on Mac. */
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);
const mod = isMac ? '⌘' : 'Ctrl';
const modKey = isMac ? 'Meta' : 'Control';

/** Groups are separated by a thin line. */
const GROUPS: ToolbarButton[][] = [
  [
    {
      label: 'Bold',
      icon: Bold,
      shortcut: `${mod}+B`,
      keys: `${modKey}+B`,
      active: 'bold',
      run: (editor) => editor.chain().focus().toggleBold().run(),
    },
    {
      label: 'Italic',
      icon: Italic,
      shortcut: `${mod}+I`,
      keys: `${modKey}+I`,
      active: 'italic',
      run: (editor) => editor.chain().focus().toggleItalic().run(),
    },
    {
      label: 'Underline',
      icon: Underline,
      shortcut: `${mod}+U`,
      keys: `${modKey}+U`,
      active: 'underline',
      run: (editor) => editor.chain().focus().toggleUnderline().run(),
    },
    {
      label: 'Strikethrough',
      icon: Strikethrough,
      shortcut: `${mod}+Shift+S`,
      keys: `${modKey}+Shift+S`,
      active: 'strike',
      run: (editor) => editor.chain().focus().toggleStrike().run(),
    },
  ],
  [
    {
      label: 'Heading 1',
      icon: Heading1,
      shortcut: `${mod}+Alt+1`,
      keys: `${modKey}+Alt+1`,
      active: 'h1',
      run: (editor) => editor.chain().focus().toggleHeading({ level: 1 }).run(),
    },
    {
      label: 'Heading 2',
      icon: Heading2,
      shortcut: `${mod}+Alt+2`,
      keys: `${modKey}+Alt+2`,
      active: 'h2',
      run: (editor) => editor.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      label: 'Heading 3',
      icon: Heading3,
      shortcut: `${mod}+Alt+3`,
      keys: `${modKey}+Alt+3`,
      active: 'h3',
      run: (editor) => editor.chain().focus().toggleHeading({ level: 3 }).run(),
    },
  ],
  [
    {
      label: 'Bulleted list',
      icon: List,
      shortcut: `${mod}+Shift+8`,
      keys: `${modKey}+Shift+8`,
      active: 'bulletList',
      run: (editor) => editor.chain().focus().toggleBulletList().run(),
    },
    {
      label: 'Numbered list',
      icon: ListOrdered,
      shortcut: `${mod}+Shift+7`,
      keys: `${modKey}+Shift+7`,
      active: 'orderedList',
      run: (editor) => editor.chain().focus().toggleOrderedList().run(),
    },
    {
      label: 'Quote',
      icon: TextQuote,
      shortcut: `${mod}+Shift+B`,
      keys: `${modKey}+Shift+B`,
      active: 'blockquote',
      run: (editor) => editor.chain().focus().toggleBlockquote().run(),
    },
    {
      label: 'Inline code',
      icon: Code,
      shortcut: `${mod}+E`,
      keys: `${modKey}+E`,
      active: 'code',
      run: (editor) => editor.chain().focus().toggleCode().run(),
    },
    {
      label: 'Code block',
      icon: SquareCode,
      shortcut: `${mod}+Alt+C`,
      keys: `${modKey}+Alt+C`,
      active: 'codeBlock',
      run: (editor) => editor.chain().focus().toggleCodeBlock().run(),
    },
    {
      label: 'Divider',
      icon: Minus,
      shortcut: 'Type --- and a space',
      keys: '',
      run: (editor) => editor.chain().focus().setHorizontalRule().run(),
    },
  ],
];

const UNDO_REDO: ToolbarButton[] = [
  {
    label: 'Undo',
    icon: Undo2,
    shortcut: `${mod}+Z`,
    keys: `${modKey}+Z`,
    enabled: 'canUndo',
    run: (editor) => editor.chain().focus().undo().run(),
  },
  {
    label: 'Redo',
    icon: Redo2,
    shortcut: isMac ? '⌘+Shift+Z' : 'Ctrl+Y',
    keys: isMac ? 'Meta+Shift+Z' : 'Control+Y',
    enabled: 'canRedo',
    run: (editor) => editor.chain().focus().redo().run(),
  },
];

interface EditorToolbarProps {
  editor: Editor;
  /** Opens the link dialog (also bound to Ctrl+K by the editor page). */
  onLinkClick: () => void;
  /** True while the note is being saved: no button changes the text. */
  readOnly?: boolean;
}

/**
 * The formatting toolbar. It is one Tab stop: arrow keys move between buttons
 * (the "roving tabindex" pattern), and aria-pressed says which styles are on.
 */
export function EditorToolbar({
  editor,
  onLinkClick,
  readOnly = false,
}: EditorToolbarProps): ReactElement {
  // Re-renders the toolbar only when one of these values changes, not on every key press.
  const state = useEditorState({
    editor,
    selector: ({ editor: current }): ToolbarState => ({
      bold: current.isActive('bold'),
      italic: current.isActive('italic'),
      underline: current.isActive('underline'),
      strike: current.isActive('strike'),
      h1: current.isActive('heading', { level: 1 }),
      h2: current.isActive('heading', { level: 2 }),
      h3: current.isActive('heading', { level: 3 }),
      bulletList: current.isActive('bulletList'),
      orderedList: current.isActive('orderedList'),
      blockquote: current.isActive('blockquote'),
      code: current.isActive('code'),
      codeBlock: current.isActive('codeBlock'),
      link: current.isActive('link'),
      canUndo: current.can().undo(),
      canRedo: current.can().redo(),
    }),
  });

  const linkButton: ToolbarButton = {
    label: 'Link',
    icon: Link,
    shortcut: `${mod}+K`,
    keys: `${modKey}+K`,
    active: 'link',
    run: onLinkClick,
  };
  const groups = [...GROUPS.slice(0, 2), [...GROUPS[2], linkButton], UNDO_REDO];
  const buttons = groups.flat();

  const [focusIndex, setFocusIndex] = useState(0);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const moveFocus = (index: number) => {
    const next = (index + buttons.length) % buttons.length;
    setFocusIndex(next);
    refs.current[next]?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const keyMoves: Record<string, number> = {
      ArrowRight: focusIndex + 1,
      ArrowLeft: focusIndex - 1,
      Home: 0,
      End: buttons.length - 1,
    };
    if (event.key in keyMoves) {
      event.preventDefault();
      moveFocus(keyMoves[event.key]);
    }
  };

  let index = -1;
  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      aria-controls="note-content"
      onKeyDown={handleKeyDown}
      // Phones: one row that scrolls sideways, so the sticky bar stays short. Wider: wraps.
      className="flex flex-nowrap items-center gap-0.5 overflow-x-auto rounded-[var(--radius-control)] border border-line bg-surface p-1 shadow-sm sm:flex-wrap sm:overflow-x-visible"
    >
      {groups.map((group, groupIndex) => (
        <div key={group[0].label} className="flex shrink-0 items-center gap-0.5">
          {groupIndex > 0 && <span aria-hidden="true" className="mx-1 h-5 w-px bg-line" />}
          {group.map((button) => {
            index += 1;
            const myIndex = index;
            const Icon = button.icon;
            const pressed = button.active ? state[button.active] : undefined;
            const disabled = readOnly || (button.enabled ? !state[button.enabled] : false);
            return (
              <button
                key={button.label}
                ref={(element) => {
                  refs.current[myIndex] = element;
                }}
                type="button"
                tabIndex={myIndex === focusIndex ? 0 : -1}
                aria-label={button.label}
                aria-pressed={pressed}
                aria-keyshortcuts={button.keys || undefined}
                title={`${button.label} (${button.shortcut})`}
                // aria-disabled (not disabled) keeps the button reachable with the arrow keys.
                aria-disabled={disabled || undefined}
                onFocus={() => {
                  setFocusIndex(myIndex);
                }}
                // Keeps the text selection in the editor when a button is clicked.
                onMouseDown={(event) => {
                  event.preventDefault();
                }}
                onClick={() => {
                  if (!disabled) {
                    button.run(editor);
                  }
                }}
                className={cn(
                  'flex size-9 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink',
                  'aria-pressed:bg-accent-soft aria-pressed:text-accent',
                  'aria-disabled:cursor-not-allowed aria-disabled:opacity-40 aria-disabled:hover:bg-transparent',
                )}
              >
                <Icon aria-hidden="true" className="size-4" />
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
