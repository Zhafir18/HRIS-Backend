BEGIN;

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

ALTER TABLE department ADD COLUMN IF NOT EXISTS head_id uuid;

CREATE TABLE IF NOT EXISTS task (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  department_id uuid NOT NULL REFERENCES department(id),
  title varchar(150) NOT NULL,
  description text,
  assignee_id uuid NOT NULL REFERENCES "Users"(id),
  created_by uuid NOT NULL REFERENCES "Users"(id),
  status varchar(20) NOT NULL DEFAULT 'todo',
  priority varchar(10) NOT NULL DEFAULT 'medium',
  due_date date,
  completed_at timestamp,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now(),
  deleted_at timestamp
);

CREATE TABLE IF NOT EXISTS task_comment (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  task_id uuid NOT NULL REFERENCES task(id),
  user_id uuid NOT NULL REFERENCES "Users"(id),
  body text NOT NULL,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now(),
  deleted_at timestamp
);

CREATE TABLE IF NOT EXISTS task_attachment (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  task_id uuid NOT NULL REFERENCES task(id),
  uploaded_by uuid NOT NULL REFERENCES "Users"(id),
  file_name varchar(255) NOT NULL,
  mime_type varchar(100) NOT NULL,
  size int NOT NULL,
  data text NOT NULL,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now(),
  deleted_at timestamp
);

COMMIT;
