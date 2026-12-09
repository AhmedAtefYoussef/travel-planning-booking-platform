import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useUnsavedChanges } from './use-unsaved-changes';

function fireBeforeUnload(): Event {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event;
}

describe('useUnsavedChanges (GEN-14)', () => {
  it('lets the page unload freely while the form is clean', () => {
    renderHook(() => useUnsavedChanges(false));
    expect(fireBeforeUnload().defaultPrevented).toBe(false);
  });

  it('asks the browser to confirm leaving while the form is dirty', () => {
    renderHook(() => useUnsavedChanges(true));
    expect(fireBeforeUnload().defaultPrevented).toBe(true);
  });

  it('stops warning once the form is saved (clean again) or unmounted', () => {
    const { rerender, unmount } = renderHook(
      ({ dirty }) => useUnsavedChanges(dirty),
      { initialProps: { dirty: true } },
    );
    rerender({ dirty: false });
    expect(fireBeforeUnload().defaultPrevented).toBe(false);

    rerender({ dirty: true });
    unmount();
    expect(fireBeforeUnload().defaultPrevented).toBe(false);
  });
});
