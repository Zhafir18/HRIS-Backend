import { randomBytes } from 'crypto';
import { QueryRunner } from 'typeorm';
import { databaseOptions, ENTITIES } from '../options';
import { Base1766534400000, TABLES } from './1766534400000-base';

const databaseWith = (tables: string[]) => {
  const queries: string[] = [];
  const query = (sql: string) => {
    if (sql.includes('pg_tables')) return Promise.resolve(tables.map((name) => ({ name })));
    queries.push(sql);
    return Promise.resolve();
  };
  return { queries, runner: { query } as unknown as QueryRunner };
};

beforeAll(() => {
  process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString('base64');
});

describe('base migration', () => {
  it('creates every table in an empty database', async () => {
    const { queries, runner } = databaseWith([]);
    await new Base1766534400000().up(runner);
    expect(queries.filter((sql) => sql.startsWith('CREATE TABLE'))).toHaveLength(ENTITIES.length);
  });

  it('changes nothing in a database that already has the tables', async () => {
    const { queries, runner } = databaseWith([...TABLES, 'migrations', 'something_else']);
    await new Base1766534400000().up(runner);
    expect(queries).toEqual([]);
  });

  it('stops and names the missing tables of a database that is behind', async () => {
    const { queries, runner } = databaseWith(TABLES.filter((name) => name !== 'payroll_setting'));
    await expect(new Base1766534400000().up(runner)).rejects.toThrow('payroll_setting');
    expect(queries).toEqual([]);
  });
});

it('never lets TypeORM change the tables by itself, whatever DB_SYNCHRONIZE says', () => {
  const options = databaseOptions((name) => (name === 'DB_SYNCHRONIZE' ? 'true' : undefined));
  expect(options.synchronize).toBe(false);
  expect(options.migrationsRun).toBe(true);
});
