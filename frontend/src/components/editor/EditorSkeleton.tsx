import type { ReactElement } from 'react';
import { Skeleton } from '../ui/Skeleton';

/**
 * Shown while the editor code or the note is loading.
 * It imports nothing from TipTap, so it can be shown before the editor bundle arrives.
 */
export function EditorSkeleton(): ReactElement {
  return (
    <div aria-busy="true" className="mx-auto max-w-3xl">
      <p role="status" className="sr-only">
        Loading the editor…
      </p>
      <div className="flex justify-end gap-2">
        <Skeleton className="h-10 w-20" />
        <Skeleton className="h-10 w-20" />
      </div>
      <Skeleton className="mt-8 h-10 w-2/3" />
      <Skeleton className="mt-6 h-11 w-full" />
      <div className="mt-6 space-y-3">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-11/12" />
        <Skeleton className="h-4 w-4/5" />
      </div>
    </div>
  );
}
