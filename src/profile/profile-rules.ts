import { addDays } from 'src/common/wib-time';
import { ContractType, EmployeeProfile } from 'src/entity/employee-profile.entity';

/** Why these contract details do not fit together, or null. */
export function contractProblem({
  contract_type,
  contract_end,
  join_date,
}: Pick<EmployeeProfile, 'contract_type' | 'contract_end' | 'join_date'>): string | null {
  if (!contract_end) return null;
  if (contract_type !== ContractType.CONTRACT && contract_type !== ContractType.INTERN) {
    return 'Only a contract or internship has an end date';
  }
  if (join_date && contract_end < join_date) return 'The contract cannot end before the join date';
  return null;
}

export enum ContractFilter {
  /** Ends within the notice period, or has ended. */
  ATTENTION = 'attention',
  WITHIN_90_DAYS = 'within_90_days',
  ENDED = 'ended',
}

const CONTRACT_NOTICE_DAYS = 30;

/** First and last end date that a filter selects. The last day of a contract is still part of it. */
export function contractEndRange(filter: ContractFilter, today: string): { from?: string; to: string } {
  switch (filter) {
    case ContractFilter.ATTENTION:
      return { to: addDays(today, CONTRACT_NOTICE_DAYS) };
    case ContractFilter.WITHIN_90_DAYS:
      return { from: today, to: addDays(today, 90) };
    case ContractFilter.ENDED:
      return { to: addDays(today, -1) };
  }
}
