import type { ReactElement } from 'react';
import { WifiOff } from 'lucide-react';
import { Button } from '../ui/Button';
import { Logo } from '../ui/Logo';
import { Spinner } from '../ui/Spinner';

/** Shown instead of any page while the session check runs, so no wrong page flashes. */
export function SessionCheckScreen(): ReactElement {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4">
      <Logo />
      <p role="status" className="flex items-center gap-2 text-sm text-ink-muted">
        <Spinner />
        Checking your session…
      </p>
    </div>
  );
}

/** Shown when the server cannot be reached during the first session check. */
export function ServerUnavailableScreen({ onRetry }: { onRetry: () => void }): ReactElement {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <WifiOff aria-hidden="true" className="size-10 text-ink-muted" />
      <h1 className="mt-5 font-serif text-2xl font-semibold text-ink">We can’t reach the server</h1>
      <p className="mt-2 max-w-sm text-ink-muted">
        Check your internet connection. If it is working, the server may be restarting.
      </p>
      <Button className="mt-6" onClick={onRetry}>
        Try again
      </Button>
    </main>
  );
}
