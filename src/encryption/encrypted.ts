import { ValueTransformer } from 'typeorm';
import { decrypt, encrypt } from './cipher';

export interface EncryptedTransformer extends ValueTransformer {
  /** "table.column" */
  place: string;
}

const column = <T>(place: string, toText: (value: T) => string, fromText: (text: string) => unknown) => ({
  place,
  to: (value: T | null | undefined) => (value === null || value === undefined ? value : encrypt(toText(value), place)),
  from: (stored: string | null | undefined) =>
    stored === null || stored === undefined ? stored : fromText(decrypt(stored, place)),
});

const fixed = (scale: number) => (value: number | string) => Number(value).toFixed(scale);

/**
 * Transformers for a column of type text that is encrypted in the database. Postgres
 * cannot search, sort or add up such a column. The background job finds the columns
 * by their transformer, so a new one needs nothing more than this and a migration.
 */
export const encrypted = {
  text: (place: string): EncryptedTransformer => column<string>(place, String, (text) => text),
  number: (place: string, scale: number): EncryptedTransformer => column(place, fixed(scale), Number),
  /** Read as text with all decimals, like a decimal column of Postgres. */
  decimal: (place: string, scale: number): EncryptedTransformer => column(place, fixed(scale), (text) => text),
  json: (place: string): EncryptedTransformer => column<unknown>(place, JSON.stringify, (text) => JSON.parse(text)),
};

export const isEncrypted = (transformer: unknown): transformer is EncryptedTransformer =>
  typeof (transformer as EncryptedTransformer | undefined)?.place === 'string';
