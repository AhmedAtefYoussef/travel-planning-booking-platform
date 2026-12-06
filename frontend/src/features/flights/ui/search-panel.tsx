'use client';

import { Pencil } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/button';

type SearchPanelProps = {
  /** One line describing the current search (model/summary.ts). */
  summary: string;
  /** True once a search has results: phones then show the summary instead of the form. */
  collapsible: boolean;
  /** The search form. */
  children: ReactNode;
};

/**
 * GEN-15 on phones: once a search has results, the full form (about 900 px tall at 375 px) folds
 * into a one-line summary with "Edit search", so the results start on the first screen. From the
 * `md` breakpoint up the form always stays open. Pure CSS breakpoints, so there is no layout shift
 * and nothing depends on measuring the screen in JavaScript.
 */
export function SearchPanel({
  summary,
  collapsible,
  children,
}: SearchPanelProps) {
  const [open, setOpen] = useState(false);
  const formId = useId();
  const formBox = useRef<HTMLDivElement>(null);

  // Opening on request moves focus into the form, so keyboard users land on its first field.
  useEffect(() => {
    if (open)
      formBox.current
        ?.querySelector<HTMLElement>(
          'input:not([type=hidden]), button, select, textarea',
        )
        ?.focus();
  }, [open]);

  if (!collapsible) return <>{children}</>;
  return (
    <>
      <div
        className={cn(
          'flex items-center justify-between gap-3 rounded-xl border bg-card p-3 md:hidden',
          open && 'hidden',
        )}
      >
        <p className="min-w-0 text-sm">
          <span className="sr-only">Current search: </span>
          {summary}
        </p>
        <Button
          type="button"
          variant="outline"
          className="h-11 shrink-0"
          aria-expanded={open}
          aria-controls={formId}
          onClick={() => setOpen(true)}
        >
          <Pencil aria-hidden="true" /> Edit search
        </Button>
      </div>
      <div
        id={formId}
        ref={formBox}
        className={cn(open ? 'block' : 'hidden md:block')}
      >
        {children}
      </div>
    </>
  );
}
