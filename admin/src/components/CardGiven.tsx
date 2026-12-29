import { oneOf, wereTold } from '@/lib/cardAsks';
import { wholeNumber } from '@/lib/validation/form';

/** After giving a punch card, which comes back to the café or the list with ?told=12. */
export function CardGiven({ told }: { told: string | string[] | undefined }) {
  const people = wholeNumber(oneOf(told));
  if (people === null) return null;
  return (
    <p className="form-notice" role="status">
      The punch card is on. {wereTold(people)}
    </p>
  );
}
