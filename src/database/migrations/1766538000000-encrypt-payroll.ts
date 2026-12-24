import { MigrationInterface, QueryRunner } from 'typeorm';
import { makePlain, makeText } from 'src/encryption/change-columns';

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

export class EncryptPayroll1766538000000 implements MigrationInterface {
  name = 'EncryptPayroll1766538000000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query('CREATE TABLE encryption_key (id varchar(8) PRIMARY KEY, created_at timestamp NOT NULL DEFAULT now())');
    await makeText(runner, COLUMNS);
    // These were readable; the app now looks for a hash.
    await runner.query(
      'UPDATE "Users" SET reset_password_token = NULL, reset_password_expires = NULL WHERE reset_password_token IS NOT NULL',
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await makePlain(runner, COLUMNS);
    await runner.query('UPDATE "Users" SET reset_password_token = NULL, reset_password_expires = NULL');
    await runner.query('DROP TABLE encryption_key');
  }
}
