import { Fragment } from 'react';
import { summaryParts } from '../model/summary';
import type { SearchFormValues } from '../model/search-params';

/**
 * The one-line search summary for phones (GEN-15). The arrow and the dots are hidden from screen
 * readers, which would read them as "arrow" and "dot"; they hear "CAI to DXB, Sun, Dec 20, 2026,
 * 2 adults, 1 child, Any cabin" instead.
 */
export function SearchSummary({ values }: { values: SearchFormValues }) {
  const { from, to, round, details } = summaryParts(values);
  return (
    <>
      {from} <span aria-hidden="true">{round ? '⇄' : '→'}</span>
      <span className="sr-only">to</span> {to}
      {details.map((part) => (
        <Fragment key={part}>
          <span aria-hidden="true"> · </span>
          <span className="sr-only">, </span>
          {part}
        </Fragment>
      ))}
    </>
  );
}
