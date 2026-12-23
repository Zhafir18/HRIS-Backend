import { BadRequestException } from '@nestjs/common';

// Working days follow WIB (UTC+7, no daylight saving), whatever time zone the
// server runs in. Do not set TZ on a server that already has data instead: the
// timestamp columns have no zone, so existing records would shift by 7 hours.
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

const toWib = (instant: Date) => new Date(instant.getTime() + WIB_OFFSET_MS);

/** Clock time in WIB, as HH:mm. */
export const wibTime = (instant: Date): string => toWib(instant).toISOString().slice(11, 16);

/** The moment of a WIB date (YYYY-MM-DD) and clock time (HH:mm). */
export const wibInstant = (date: string, time: string): Date => parseInstant(`${date}T${time}:00.000+07:00`);

export function addDays(date: string, days: number): string {
  const day = new Date(date);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

/** Calendar date in WIB, as YYYY-MM-DD. */
export const wibDate = (instant: Date): string =>
  toWib(instant).toISOString().slice(0, 10);

/** First and last millisecond of a WIB calendar date. */
export const wibDayRange = (date: string): { start: Date; end: Date } => ({
  start: parseInstant(`${date}T00:00:00.000+07:00`),
  end: parseInstant(`${date}T23:59:59.999+07:00`),
});

/** Range between two values, each a WIB date or a full timestamp. */
export const wibRange = (from: string, to: string): { start: Date; end: Date } => ({
  start: DATE_ONLY.test(from) ? wibDayRange(from).start : parseInstant(from),
  end: DATE_ONLY.test(to) ? wibDayRange(to).end : parseInstant(to),
});

/** The WIB day of a date or a full timestamp. */
export const wibDayOf = (value: string): { start: Date; end: Date } =>
  wibDayRange(DATE_ONLY.test(value) ? value : wibDate(parseInstant(value)));

function parseInstant(value: string): Date {
  const instant = new Date(value);
  if (Number.isNaN(instant.getTime())) {
    throw new BadRequestException('Format tanggal tidak valid');
  }
  return instant;
}
