import { MigrationInterface, QueryRunner } from 'typeorm';
import { makePlain, makeText } from 'src/encryption/change-columns';
import { claimKey } from 'src/encryption/stored-values';

const REQUEST = { reason: 'varchar(500)', review_notes: 'varchar(500)' };

const COLUMNS = {
  attendance: {
    latitude: 'numeric(10,8)',
    longitude: 'numeric(11,8)',
    location: 'varchar(100)',
    face_recognition: 'text',
    check_out_latitude: 'numeric(10,8)',
    check_out_longitude: 'numeric(11,8)',
    check_out_location: 'varchar(100)',
    check_out_photo: 'text',
  },
  attendance_correction: REQUEST,
  overtime_request: REQUEST,
  leave_request: { reason: 'text', admin_notes: 'text' },
  notification: { message: 'text' },
};

/** Both kinds of request have the same columns, and so the same place. */
const placeOf = (table: string, column: string) => `${column in REQUEST && table !== 'leave_request' ? 'request' : table}.${column}`;

export class EncryptAttendance1766541600000 implements MigrationInterface {
  name = 'EncryptAttendance1766541600000';

  async up(runner: QueryRunner): Promise<void> {
    // With a wrong key the previous version has to keep working on the tables as they are.
    await claimKey(runner);
    await makeText(runner, COLUMNS);
  }

  async down(runner: QueryRunner): Promise<void> {
    await makePlain(runner, COLUMNS, placeOf);
  }
}
