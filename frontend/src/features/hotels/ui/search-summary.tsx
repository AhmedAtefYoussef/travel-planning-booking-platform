import { Fragment } from 'react';
import { summaryParts } from '../model/summary';
import type { SearchFormValues } from '../model/search-params';
import type { DestinationOption } from './search-form';

/**
 * The one-line search summary for phones (GEN-15). The dots are hidden from screen readers, which
 * would read them as "dot"; they hear the parts separated by commas instead.
 */
export function SearchSummary({
  values,
  destinations,
}: {
  values: SearchFormValues;
  destinations: readonly DestinationOption[];
}) {
  return (
    <>
      {summaryParts(values, destinations).map((part, i) => (
        <Fragment key={part}>
          {i > 0 ? (
            <>
              <span aria-hidden="true"> · </span>
              <span className="sr-only">, </span>
            </>
          ) : null}
          {part}
        </Fragment>
      ))}
    </>
  );
}
