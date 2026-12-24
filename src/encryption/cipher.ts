import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_BYTES = 32;

/** enc:<id of the key>:<iv, tag and content in base64url> */
const STORED = /^enc:([0-9a-f]{8}):([\w-]{38,})$/;

export interface Keyring {
  /** Id of the key that new values get. */
  current: string;
  keys: Map<string, Buffer>;
}

/** Says which key a value needs, without telling anything about the key itself. */
const idOf = (key: Buffer) => createHash('sha256').update('hris-key-id').update(key).digest('hex').slice(0, 8);

function parseKey(value: string | undefined, name: string): Buffer {
  const text = (value ?? '').trim();
  const key = Buffer.from(text, 'base64');
  if (key.length !== KEY_BYTES || key.toString('base64') !== text) {
    throw new Error(`${name} is missing or not a key of ${KEY_BYTES} bytes in base64. See DEPLOY.md, "Kunci enkripsi".`);
  }
  return key;
}

/** Old keys, separated by commas, are only for reading. */
export function createKeyring(current?: string, old?: string): Keyring {
  const key = parseKey(current, 'DATA_ENCRYPTION_KEY');
  const previous = (old ?? '')
    .split(',')
    .filter((value) => value.trim())
    .map((value) => parseKey(value, 'DATA_ENCRYPTION_KEYS_OLD'));
  return { current: idOf(key), keys: new Map([...previous, key].map((each) => [idOf(each), each])) };
}

let loaded: Keyring | undefined;

/** The keys of this server. Read once, when first needed. */
export const keyring = (): Keyring =>
  (loaded ??= createKeyring(process.env.DATA_ENCRYPTION_KEY, process.env.DATA_ENCRYPTION_KEYS_OLD));

/**
 * The place, "table.column", is not stored but has to be the same when reading:
 * someone who can only write to the database cannot move a value to another column.
 */
export function encrypt(text: string, place: string, { current, keys } = keyring()): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, keys.get(current)!, iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(Buffer.from(place));
  const content = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return `enc:${current}:${Buffer.concat([iv, cipher.getAuthTag(), content]).toString('base64url')}`;
}

/** Values from before the encryption come back as they are. */
export function decrypt(stored: string, place: string, { keys } = keyring()): string {
  const [, id, body] = STORED.exec(stored) ?? [];
  if (!id) return stored;
  const key = keys.get(id);
  if (!key) throw new Error(`No encryption key ${id} for ${place}`);
  const bytes = Buffer.from(body, 'base64url');
  try {
    const decipher = createDecipheriv(ALGORITHM, key, bytes.subarray(0, IV_BYTES), { authTagLength: TAG_BYTES });
    decipher.setAAD(Buffer.from(place));
    decipher.setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    return decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES), undefined, 'utf8') + decipher.final('utf8');
  } catch {
    throw new Error(`A value of ${place} was changed or damaged`);
  }
}

export const isCurrent = (stored: string, { current } = keyring()): boolean => STORED.exec(stored)?.[1] === current;
