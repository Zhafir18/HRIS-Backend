/** Postgres returns decimals as text; the API uses numbers. */
export const decimalAsNumber = {
  to: (value: unknown) => value,
  from: (value: string | null): number | null => (value === null ? null : Number(value)),
};
