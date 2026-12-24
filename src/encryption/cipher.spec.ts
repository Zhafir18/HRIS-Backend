import { randomBytes } from 'crypto';
import { createKeyring, decrypt, encrypt, isCurrent } from './cipher';

const key = () => randomBytes(32).toString('base64');
const PLACE = 'salary.amount';

describe('cipher', () => {
  const ring = createKeyring(key());

  it.each(['5000000.00', '', 'Ibu Sari – 😀', 'x'.repeat(300_000)])('gives back what was encrypted', (text) => {
    const stored = encrypt(text, PLACE, ring);
    expect(stored).toMatch(/^enc:[0-9a-f]{8}:[\w-]+$/);
    expect(decrypt(stored, PLACE, ring)).toBe(text);
  });

  it('never stores the same value the same way twice', () => {
    expect(encrypt('5000000.00', PLACE, ring)).not.toBe(encrypt('5000000.00', PLACE, ring));
  });

  it('reads a value from before the encryption as it is', () => {
    expect(decrypt('5000000.00', PLACE, ring)).toBe('5000000.00');
    expect(decrypt('enc:is how this note starts', PLACE, ring)).toBe('enc:is how this note starts');
  });

  it('refuses a changed value, also one copied from another column', () => {
    const stored = encrypt('5000000.00', PLACE, ring);
    const at = stored.length - 5;
    const changed = stored.slice(0, at) + (stored[at] === 'A' ? 'B' : 'A') + stored.slice(at + 1);
    expect(() => decrypt(changed, PLACE, ring)).toThrow(PLACE);
    expect(() => decrypt(stored, 'salary.base_salary', ring)).toThrow('salary.base_salary');
  });

  it('refuses a value of an unknown key', () => {
    const stored = encrypt('5000000.00', PLACE, createKeyring(key()));
    expect(() => decrypt(stored, PLACE, ring)).toThrow('key');
  });

  it('still reads values of an old key after a change of keys', () => {
    const [before, after] = [key(), key()];
    const stored = encrypt('5000000.00', PLACE, createKeyring(before));
    const changed = createKeyring(after, `${key()}, ${before}`);
    expect(decrypt(stored, PLACE, changed)).toBe('5000000.00');
    expect(isCurrent(stored, changed)).toBe(false);
    expect(isCurrent(encrypt('1', PLACE, changed), changed)).toBe(true);
  });

  it.each([undefined, '', 'short', randomBytes(16).toString('base64'), 'g'.repeat(64)])(
    'refuses a missing or wrong key without showing it',
    (value) => {
      expect(() => createKeyring(value)).toThrow('DATA_ENCRYPTION_KEY');
      if (value) expect(() => createKeyring(value)).not.toThrow(value);
    },
  );
});
