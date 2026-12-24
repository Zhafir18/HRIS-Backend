/** Postgres returns decimals as text; the API uses numbers. */
export const decimalAsNumber = {
  to: (value: unknown) => value,
  from: (value: string | null): number | null => (value === null ? null : Number(value)),
};

/** The largest amount that fits decimal(12,2). */
export const MAX_AMOUNT = 9_999_999_999.99;
