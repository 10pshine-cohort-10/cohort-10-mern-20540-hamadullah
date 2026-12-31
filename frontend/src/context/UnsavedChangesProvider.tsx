import { useMemo, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { UnsavedChangesContext } from './unsaved-changes';

export function UnsavedChangesProvider({ children }: { children: ReactNode }): ReactElement {
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const value = useMemo(() => ({ hasUnsavedChanges, setHasUnsavedChanges }), [hasUnsavedChanges]);
  return <UnsavedChangesContext value={value}>{children}</UnsavedChangesContext>;
}
