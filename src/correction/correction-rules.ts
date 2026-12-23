import { addDays } from 'src/common/wib-time';

export interface CorrectionTimes {
  /** WIB date and clock times. */
  date: string;
  check_in: string;
  check_out: string;
}

/** Why a correction is refused, or null. */
export function correctionProblem(
  { date, check_in, check_out }: CorrectionTimes,
  { today, accountCreated }: { today: string; accountCreated: string },
): string | null {
  if (date >= today) return 'A correction can be for yesterday or earlier';
  if (date < addDays(today, -31)) return 'A correction can go back at most 31 days';
  if (date < accountCreated) return 'This day is before your account was created';
  if (check_out <= check_in) return 'The check-out must be after the check-in';
  return null;
}
