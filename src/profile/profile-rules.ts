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
