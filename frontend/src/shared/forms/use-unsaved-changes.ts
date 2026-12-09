'use client';

import { useEffect } from 'react';

/**
 * Warns before the tab is closed, reloaded or sent to another site while a form has unsaved
 * changes (GEN-14). The browser shows its own "Leave site?" prompt; the message cannot be
 * customised. Pass react-hook-form's `formState.isDirty` (and keep it false while saving).
 *
 * In-app exits (a Cancel button or link) should use `DiscardChangesLink`, which asks with the
 * app's own dialog. The listener is only attached while the form is dirty.
 */
export function useUnsavedChanges(dirty: boolean): void {
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Older browsers need returnValue set to show the prompt.
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);
}
