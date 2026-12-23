-- Only needed when DB_SYNCHRONIZE is not "true"; otherwise TypeORM creates these.
BEGIN;

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS holiday (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  date date NOT NULL UNIQUE,
  name varchar(100) NOT NULL
);

CREATE TABLE IF NOT EXISTS leave_allowance (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id uuid NOT NULL REFERENCES "Users"(id),
  year int NOT NULL,
  quota int NOT NULL,
  adjustment int NOT NULL DEFAULT 0,
  UNIQUE (user_id, year)
);

COMMIT;
