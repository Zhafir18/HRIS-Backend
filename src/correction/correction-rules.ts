import { addDays } from 'src/common/wib-time';

/** How far back a correction can go. */
const DAYS_BACK = 31;

/** The first and last day that can be corrected. */
export const correctionPeriod = (today: string, firstDay: string): { from: string; to: string } => {
  const from = addDays(today, -DAYS_BACK);
  return { from: from > firstDay ? from : firstDay, to: addDays(today, -1) };
};

export interface CorrectionTimes {
  /** WIB date and clock times. */
  date: string;
  check_in: string;
  check_out: string;
}

/** Why a correction is refused, or null. */
export function correctionProblem(
  { date, check_in, check_out }: CorrectionTimes,
  { today, firstDay }: { today: string; firstDay: string },
): string | null {
  if (date >= today) return 'A correction can be for yesterday or earlier';
  if (date < addDays(today, -DAYS_BACK)) return `A correction can go back at most ${DAYS_BACK} days`;
  if (date < firstDay) return 'This day is before the first day of employment';
  if (check_out <= check_in) return 'The check-out must be after the check-in';
  return null;
}
