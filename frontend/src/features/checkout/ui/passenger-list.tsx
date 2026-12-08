import type { Schemas } from '@/shared/api/types';

type Passenger = Pick<
  Schemas['PassengerDto'],
  'type' | 'firstName' | 'lastName' | 'extraBags'
> & { extraBagsWeightKg?: number | null };

const TYPE_LABEL: Record<Passenger['type'], string> = {
  ADULT: 'Adult',
  CHILD: 'Child',
  INFANT: 'Infant',
};

/** "2 extra bags (30 kg)" or "No extra bags", from the API's own passenger fields. */
export function extraBagsLabel(p: Passenger): string {
  if (!p.extraBags) return 'No extra bags';
  const bags = `${p.extraBags} extra bag${p.extraBags === 1 ? '' : 's'}`;
  return p.extraBagsWeightKg ? `${bags} (${p.extraBagsWeightKg} kg)` : bags;
}

/** Each passenger with name, type and extra bags, so the traveller can check them before paying (FLT-21). */
export function PassengerList({
  passengers,
}: {
  passengers: readonly Passenger[];
}) {
  return (
    <section aria-label="Passengers" className="space-y-1">
      <h3 className="text-sm font-medium">
        {passengers.length} passenger{passengers.length === 1 ? '' : 's'}
      </h3>
      <ul className="space-y-1 text-sm">
        {passengers.map((p, i) => (
          <li key={i} className="flex flex-wrap justify-between gap-x-4">
            <span>
              {p.firstName} {p.lastName}{' '}
              <span className="text-muted-foreground">
                ({TYPE_LABEL[p.type]})
              </span>
            </span>
            <span className="text-muted-foreground">{extraBagsLabel(p)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
