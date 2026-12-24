import { MigrationInterface, QueryRunner } from 'typeorm';
import { decryptStored, EncryptedColumn } from 'src/encryption/stored-values';

const COLUMNS = {
  employee_profile: {
    phone: 'varchar(30)',
    emergency_name: 'varchar(100)',
    emergency_phone: 'varchar(30)',
    base_salary: 'numeric(12,2)',
    tax_status: 'varchar(4)',
  },
  salary: {
    amount: 'numeric(12,2)',
    base_salary: 'numeric(12,2)',
    items: 'jsonb',
    attendance: 'jsonb',
    tax: 'jsonb',
  },
};

/** Only makes room: the values stay as they are until the EncryptionService encrypts them. */
export class EncryptPayroll1766538000000 implements MigrationInterface {
  name = 'EncryptPayroll1766538000000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query('CREATE TABLE encryption_key (id varchar(8) PRIMARY KEY, created_at timestamp NOT NULL DEFAULT now())');
    for (const [table, columns] of Object.entries(COLUMNS)) {
      const changes = Object.keys(columns).map((name) => `ALTER COLUMN "${name}" TYPE text USING "${name}"::text`);
      await runner.query(`ALTER TABLE "${table}" ${changes.join(', ')}`);
    }
    // These were readable; the app now looks for a hash.
    await runner.query(
      'UPDATE "Users" SET reset_password_token = NULL, reset_password_expires = NULL WHERE reset_password_token IS NOT NULL',
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    for (const [table, columns] of Object.entries(COLUMNS)) {
      await runner.query(`LOCK TABLE "${table}" IN ACCESS EXCLUSIVE MODE`);
      const encrypted: EncryptedColumn[] = Object.keys(columns).map((column) => ({
        table,
        column,
        place: `${table}.${column}`,
      }));
      await decryptStored(runner, encrypted);
      const changes = Object.entries(columns).map(([name, type]) => `ALTER COLUMN "${name}" TYPE ${type} USING "${name}"::${type}`);
      await runner.query(`ALTER TABLE "${table}" ${changes.join(', ')}`);
    }
    await runner.query('UPDATE "Users" SET reset_password_token = NULL, reset_password_expires = NULL');
    await runner.query('DROP TABLE encryption_key');
  }
}
