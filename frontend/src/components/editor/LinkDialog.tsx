import type { Editor } from '@tiptap/core';
import { useRef, useState } from 'react';
import type { ReactElement, SubmitEvent } from 'react';
import { normalizeLinkUrl } from '../../lib/links';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { TextField } from '../ui/TextField';

interface LinkDialogProps {
  editor: Editor;
  onClose: () => void;
}

/**
 * Adds, changes or removes a link. Only web (http/https) and email links are accepted,
 * the same as the server keeps. "example.com" becomes "https://example.com".
 * Render it only while it is open, so it starts fresh each time.
 */
export function LinkDialog({ editor, onClose }: LinkDialogProps): ReactElement {
  const existing = editor.getAttributes('link').href as string | undefined;
  const [value, setValue] = useState(existing ?? '');
  const [error, setError] = useState<string | undefined>();
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const href = normalizeLinkUrl(value);
    if (!href) {
      setError('Enter a web address (like example.com) or an email address.');
      inputRef.current?.focus();
      return;
    }
    const chain = editor.chain().focus();
    if (editor.state.selection.empty && !editor.isActive('link')) {
      // Nothing selected: insert the address itself as the link text.
      chain
        .insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] })
        .run();
    } else {
      chain.extendMarkRange('link').setLink({ href }).run();
    }
    onClose();
  };

  const removeLink = () => {
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
    onClose();
  };

  return (
    <Dialog
      open
      title={existing ? 'Edit link' : 'Add link'}
      description="Links open in a new tab. Web and email addresses only."
      initialFocusRef={inputRef}
      onClose={() => {
        editor.commands.focus();
        onClose();
      }}
    >
      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-5">
        <TextField
          label="Link address"
          inputRef={inputRef}
          value={value}
          error={error}
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder="https://example.com"
          onChange={(event) => {
            setValue(event.target.value);
            setError(undefined);
          }}
        />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
          {existing && (
            <Button variant="ghost" className="sm:mr-auto" onClick={removeLink}>
              Remove link
            </Button>
          )}
          <Button
            variant="secondary"
            className={existing ? undefined : 'sm:ml-auto'}
            onClick={() => {
              editor.commands.focus();
              onClose();
            }}
          >
            Cancel
          </Button>
          <Button type="submit">Save link</Button>
        </div>
      </form>
    </Dialog>
  );
}
