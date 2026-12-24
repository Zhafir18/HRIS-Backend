import { QueryRunner } from 'typeorm';
import { decryptStored } from './stored-values';

/** Table → column → the type it had before. */
export type FormerTypes = Record<string, Record<string, string>>;

/** Encrypted values are text. The values stay as they are until the EncryptionService encrypts them. */
export async function makeText(runner: QueryRunner, tables: FormerTypes): Promise<void> {
  for (const [table, columns] of Object.entries(tables)) {
    const changes = Object.keys(columns).map((name) => `ALTER COLUMN "${name}" TYPE text USING "${name}"::text`);
    await runner.query(`ALTER TABLE "${table}" ${changes.join(', ')}`);
  }
}

/** Decrypts everything and gives the columns their former type back. */
export async function makePlain(
  runner: QueryRunner,
  tables: FormerTypes,
  placeOf = (table: string, column: string) => `${table}.${column}`,
): Promise<void> {
  for (const [table, columns] of Object.entries(tables)) {
    await runner.query(`LOCK TABLE "${table}" IN ACCESS EXCLUSIVE MODE`);
    await decryptStored(
      runner,
      Object.keys(columns).map((column) => ({ table, column, place: placeOf(table, column) })),
    );
    const changes = Object.entries(columns).map(
      ([name, type]) => `ALTER COLUMN "${name}" TYPE ${type} USING "${name}"::${type}`,
    );
    await runner.query(`ALTER TABLE "${table}" ${changes.join(', ')}`);
  }
}
