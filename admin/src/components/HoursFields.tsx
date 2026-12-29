import { useId } from 'react';

import type { FieldErrors } from '@/lib/validation/form';
import { DAYS, DAY_LABELS } from '@/lib/validation/hours';

/** A week of opening hours, one field a day: hours_mon to hours_sun. */
export function HoursFields({
  values,
  errors,
}: {
  values: Record<string, string>;
  errors: FieldErrors;
}) {
  const helpId = useId();
  return (
    <fieldset aria-describedby={helpId}>
      <legend>Opening hours</legend>
      <p className="hint" id={helpId}>
        24-hour times, such as 08:00-23:00. Separate two ranges with a comma. Leave a day blank if
        closed. A closing time earlier than the opening time means after midnight, so 18:00-02:00
        closes at 2 am.
      </p>
      {DAYS.map((day) => {
        const name = `hours_${day}`;
        const error = errors[name];
        return (
          <div className="day-row" key={day}>
            <label htmlFor={`${helpId}-${day}`}>{DAY_LABELS[day]}</label>
            <input
              id={`${helpId}-${day}`}
              name={name}
              defaultValue={values[name]}
              placeholder="Closed"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${helpId}-${day}-error` : undefined}
            />
            {error ? (
              <p className="error" id={`${helpId}-${day}-error`}>
                {error}
              </p>
            ) : null}
          </div>
        );
      })}
    </fieldset>
  );
}
