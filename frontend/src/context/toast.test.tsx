import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useToast } from './toast';
import { TOAST_DURATION_MS, ToastProvider } from './ToastProvider';

function Buttons() {
  const { notify } = useToast();
  return (
    <>
      <button
        type="button"
        onClick={() => {
          notify('Note deleted.');
        }}
      >
        Success
      </button>
      <button
        type="button"
        onClick={() => {
          notify('Could not save.', 'error');
        }}
      >
        Failure
      </button>
    </>
  );
}

describe('toasts', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('announces success politely and errors immediately', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <Buttons />
      </ToastProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Success' }));
    await user.click(screen.getByRole('button', { name: 'Failure' }));

    expect(screen.getByRole('status')).toHaveTextContent('Note deleted.');
    expect(screen.getByRole('alert')).toHaveTextContent('Could not save.');
  });

  it('disappears on its own, or when dismissed', async () => {
    jest.useFakeTimers();
    const user = userEvent.setup({
      advanceTimers: (ms) => {
        jest.advanceTimersByTime(ms);
      },
    });
    render(
      <ToastProvider>
        <Buttons />
      </ToastProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Success' }));
    act(() => {
      jest.advanceTimersByTime(TOAST_DURATION_MS);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Failure' }));
    await user.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps at most three messages', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <Buttons />
      </ToastProvider>,
    );

    for (let index = 0; index < 5; index += 1) {
      await user.click(screen.getByRole('button', { name: 'Success' }));
    }
    expect(screen.getAllByRole('status')).toHaveLength(3);
  });

  it('explains when useToast is used without the provider', () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useToast())).toThrow(
      'useToast must be used inside <ToastProvider>.',
    );
    jest.restoreAllMocks();
  });
});
