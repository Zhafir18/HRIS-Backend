import { decrypt, encrypt, isCurrent, Keyring, keyring } from './cipher';

/** Rows with a photo are large, so only a few at a time. */
const BATCH = 20;
const FIRST_ID = '00000000-0000-0000-0000-000000000000';

export interface Queryable {
  query(sql: string, parameters?: unknown[]): Promise<any>;
}

export interface EncryptedColumn {
  table: string;
  column: string;
  place: string;
}

interface Row {
  id: string;
  value: string;
}

/** Every filled value of a column, in steps. `skip` leaves out values that start with it. */
async function* rowsOf(db: Queryable, { table, column }: EncryptedColumn, skip: string): AsyncGenerator<Row> {
  let after = FIRST_ID;
  for (;;) {
    const rows: Row[] = await db.query(
      `SELECT id, "${column}" AS value FROM "${table}"
       WHERE id > $1 AND "${column}" IS NOT NULL AND NOT starts_with("${column}", $2)
       ORDER BY id LIMIT ${BATCH}`,
      [after, skip],
    );
    yield* rows;
    if (rows.length < BATCH) return;
    after = rows[rows.length - 1].id;
  }
}

/** Only when nobody changed the value in the meantime: what the app wrote is newer. */
const replace = (db: Queryable, { table, column }: EncryptedColumn, { id, value }: Row, by: string) =>
  db.query(`UPDATE "${table}" SET "${column}" = $1 WHERE id = $2 AND "${column}" = $3`, [by, id, value]);

/**
 * Encrypts values from before the encryption, or of an old key, with the current key.
 * Can stop at any moment: the next run continues with what is left.
 */
export async function encryptStored(
  db: Queryable,
  columns: EncryptedColumn[],
  onProblem: (message: string) => void,
  ring: Keyring = keyring(),
): Promise<{ changed: number; problems: number }> {
  const result = { changed: 0, problems: 0 };
  for (const column of columns) {
    for await (const row of rowsOf(db, column, `enc:${ring.current}:`)) {
      try {
        const text = decrypt(row.value, column.place, ring);
        const stored = encrypt(text, column.place, ring);
        if (!isCurrent(stored, ring) || decrypt(stored, column.place, ring) !== text) throw new Error('Not the same');
        await replace(db, column, row, stored);
        result.changed++;
      } catch (error) {
        result.problems++;
        onProblem(`${column.place} of ${row.id}: ${error instanceof Error ? error.message : error}`);
      }
    }
  }
  return result;
}

/** The way back, for undoing a migration. Stops at the first value it cannot read. */
export async function decryptStored(db: Queryable, columns: EncryptedColumn[]): Promise<void> {
  for (const column of columns) {
    for await (const row of rowsOf(db, column, '\u0001')) {
      const text = decrypt(row.value, column.place);
      if (text !== row.value) await replace(db, column, row, text);
    }
  }
}

/**
 * The table has the ids of all keys that values may still need. With a wrong key the
 * server must not start: it could not read the data and would add values of another key.
 */
export async function claimKey(db: Queryable, { current, keys }: Keyring = keyring()): Promise<void> {
  const rows: { id: string }[] = await db.query('SELECT id FROM encryption_key');
  const missing = rows.map(({ id }) => id).filter((id) => !keys.has(id));
  if (missing.length) {
    throw new Error(
      `The data needs encryption key ${missing.join(', ')}, which is not in DATA_ENCRYPTION_KEY or DATA_ENCRYPTION_KEYS_OLD`,
    );
  }
  await db.query('INSERT INTO encryption_key (id) VALUES ($1) ON CONFLICT DO NOTHING', [current]);
}

/** After this the server starts without the old keys. */
export const forgetOldKeys = (db: Queryable, { current }: Keyring = keyring()) =>
  db.query('DELETE FROM encryption_key WHERE id <> $1', [current]);
