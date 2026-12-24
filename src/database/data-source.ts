import { DataSource } from 'typeorm';
import { databaseOptions } from './options';

/** For the TypeORM command line (npm run migration:generate). It never changes the tables on connecting. */
export default new DataSource({ ...databaseOptions((name) => process.env[name]), migrationsRun: false });
