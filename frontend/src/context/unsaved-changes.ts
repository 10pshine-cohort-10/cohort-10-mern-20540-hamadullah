import { createContext, useContext, useEffect } from 'react';

export interface UnsavedChangesValue {
  /** True while an editor on the page has changes that are not saved. */
  hasUnsavedChanges: boolean;
  setHasUnsavedChanges: (value: boolean) => void;
}

/**
 * Lets the account menu (in the header) know whether the editor (in the page) has
 * unsaved work, so logging out can ask first instead of silently deleting it.
 */
export const UnsavedChangesContext = createContext<UnsavedChangesValue | null>(null);

export function useUnsavedChanges(): UnsavedChangesValue {
  const value = useContext(UnsavedChangesContext);
  if (!value) {
    throw new Error('useUnsavedChanges must be used inside <UnsavedChangesProvider>.');
  }
  return value;
}

/** Reports `dirty` while the calling component is on screen, and clears it when it leaves. */
export function useReportUnsavedChanges(dirty: boolean): void {
  const { setHasUnsavedChanges } = useUnsavedChanges();
  useEffect(() => {
    setHasUnsavedChanges(dirty);
    return () => {
      setHasUnsavedChanges(false);
    };
  }, [dirty, setHasUnsavedChanges]);
}
