import { randomBytes } from 'crypto';
import { DefaultNamingStrategy, getMetadataArgsStorage } from 'typeorm';
import { ENTITIES } from 'src/database/options';
import { encrypted, isEncrypted } from './encrypted';

beforeAll(() => {
  process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString('base64');
});

describe('encrypted columns', () => {
  it('keeps the types the API already used', () => {
    const roundTrip = ({ to, from }, value: unknown) => from(to(value));
    expect(roundTrip(encrypted.text('t.c'), 'Ibu')).toBe('Ibu');
    expect(roundTrip(encrypted.number('t.c', 2), 5_000_000.5)).toBe(5_000_000.5);
    // Postgres returns a decimal as text with all its decimals.
    expect(roundTrip(encrypted.decimal('t.c', 2), 5_000_000)).toBe('5000000.00');
    expect(roundTrip(encrypted.decimal('t.c', 8), '-6.2088')).toBe('-6.20880000');
    expect(roundTrip(encrypted.json('t.c'), [{ amount: 1 }])).toEqual([{ amount: 1 }]);
  });

  it('leaves an empty value empty', () => {
    for (const { to, from } of [encrypted.text('t.c'), encrypted.number('t.c', 2), encrypted.json('t.c')]) {
      expect(to(null)).toBeNull();
      expect(to(undefined)).toBeUndefined();
      expect(from(null)).toBeNull();
    }
  });

  it('is only used on a text column, under its own name', () => {
    const { columns, tables } = getMetadataArgsStorage();
    const found = columns.filter(({ options }) => isEncrypted(options.transformer));
    expect(found.length).toBeGreaterThan(0);
    for (const { target, propertyName, options } of found) {
      const table = tables.find((entry) => entry.target === target);
      if (table) {
        const name = new DefaultNamingStrategy().tableName((target as { name: string }).name, table.name);
        expect(options.transformer).toMatchObject({ place: `${name}.${propertyName}` });
      }
      expect(options.type).toBe('text');
    }
    expect(ENTITIES.length).toBeGreaterThan(0);
  });
});
