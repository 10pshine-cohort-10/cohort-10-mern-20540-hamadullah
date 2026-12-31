import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { ConfirmDialog } from './ConfirmDialog';
import { Dialog } from './Dialog';

function DialogHarness({ withFields = true }: { withFields?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
        }}
      >
        Open
      </button>
      <Dialog
        open={open}
        title="Add a link"
        description="Paste or type an address."
        onClose={() => {
          setOpen(false);
        }}
      >
        {withFields ? (
          <>
            <input aria-label="Address" />
            <button type="button">Save link</button>
          </>
        ) : (
          <p>Nothing to focus here.</p>
        )}
      </Dialog>
    </>
  );
}

describe('Dialog', () => {
  it('is a labelled modal that focuses its first field and keeps Tab inside', async () => {
    const user = userEvent.setup();
    render(<DialogHarness />);

    await user.click(screen.getByRole('button', { name: 'Open' }));

    const dialog = screen.getByRole('dialog', { name: 'Add a link' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription('Paste or type an address.');
    expect(screen.getByLabelText('Address')).toHaveFocus();
    expect(document.body.style.overflow).toBe('hidden');

    await user.tab();
    expect(screen.getByRole('button', { name: 'Save link' })).toHaveFocus();
    await user.tab();
    expect(screen.getByLabelText('Address')).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Save link' })).toHaveFocus();
  });

  it('closes with Escape and gives focus back to the button that opened it', async () => {
    const user = userEvent.setup();
    render(<DialogHarness />);
    const opener = screen.getByRole('button', { name: 'Open' });

    await user.click(opener);
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
    expect(document.body.style.overflow).toBe('');
  });

  it('closes when the backdrop is clicked', async () => {
    const user = userEvent.setup();
    render(<DialogHarness />);

    await user.click(screen.getByRole('button', { name: 'Open' }));
    await user.click(screen.getByTestId('dialog-backdrop'));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('focuses the dialog itself when it has nothing focusable, and Tab stays put', async () => {
    const user = userEvent.setup();
    render(<DialogHarness withFields={false} />);

    await user.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.getByRole('dialog')).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('dialog')).toHaveFocus();
  });
});

describe('ConfirmDialog', () => {
  const setup = (busy = false) => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    render(
      <ConfirmDialog
        open
        danger
        busy={busy}
        title="Delete this note?"
        description="This cannot be undone."
        confirmLabel="Delete"
        busyLabel="Deleting…"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );
    return { onConfirm, onCancel, user: userEvent.setup() };
  };

  it('is an alert dialog that starts on Cancel', async () => {
    const { onConfirm, onCancel, user } = setup();

    expect(screen.getByRole('alertdialog', { name: 'Delete this note?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('cannot be closed while the action is running', async () => {
    const { onCancel, user } = setup(true);

    expect(screen.getByRole('button', { name: 'Deleting…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    // Escape is sent from the dialog itself; a disabled button cannot hold the focus.
    screen.getByRole('alertdialog').focus();
    await user.keyboard('{Escape}');
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('keeps focus in the dialog when the focused button becomes busy', async () => {
    function BusyHarness() {
      const [busy, setBusy] = useState(false);
      return (
        <>
          <button type="button">Behind the dialog</button>
          <ConfirmDialog
            open
            busy={busy}
            title="Delete this note?"
            description="This cannot be undone."
            confirmLabel="Delete"
            busyLabel="Deleting…"
            onConfirm={() => {
              setBusy(true);
            }}
            onCancel={() => undefined}
          />
        </>
      );
    }
    render(<BusyHarness />);
    const user = userEvent.setup();

    await user.tab();
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveFocus();
    await user.keyboard('{Enter}');

    const dialog = screen.getByRole('alertdialog');
    expect(screen.getByRole('button', { name: 'Deleting…' })).toBeDisabled();
    expect(dialog).toHaveFocus();
    await user.tab();
    expect(dialog).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Behind the dialog' })).not.toHaveFocus();
  });
});

describe('Dialog on a short screen', () => {
  it('scrolls inside instead of growing past the window', () => {
    render(
      <Dialog open title="Add a link" onClose={() => undefined}>
        <p>Content</p>
      </Dialog>,
    );
    const panel = screen.getByRole('dialog');
    expect(panel).toHaveClass('max-h-[calc(100dvh-2rem)]', 'overflow-y-auto');
  });
});
