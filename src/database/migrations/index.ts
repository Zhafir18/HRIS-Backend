import { Base1766534400000 } from './1766534400000-base';
import { EncryptPayroll1766538000000 } from './1766538000000-encrypt-payroll';
import { EncryptAttendance1766541600000 } from './1766541600000-encrypt-attendance';

/** In the order they run. Never change one that is already live: add a new one. */
export const MIGRATIONS = [Base1766534400000, EncryptPayroll1766538000000, EncryptAttendance1766541600000];
