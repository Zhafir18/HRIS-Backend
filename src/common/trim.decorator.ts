import { Transform } from 'class-transformer';

/** Trims text before it is validated, so " a@b.co " passes and "   " counts as empty. */
export const Trim = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
