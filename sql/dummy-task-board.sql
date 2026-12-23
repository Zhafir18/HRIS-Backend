-- Data dummy task board (PostgreSQL).
-- Syarat: tabel HRIS sudah ada, dan sql/task-board.sql sudah dijalankan
-- (atau backend pernah start dengan DB_SYNCHRONIZE=true).
-- Aman dijalankan ulang: data yang sudah ada tidak dibuat dua kali.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- >>> ISI PASSWORD AKUN DUMMY DI SINI (minimal 8 karakter) <<<
SELECT set_config('dummy.password', 'GANTI_PASSWORD_INI', true);

DO $$
BEGIN
  IF current_setting('dummy.password') LIKE 'GANTI%' OR length(current_setting('dummy.password')) < 8 THEN
    RAISE EXCEPTION 'Isi dulu password akun dummy di baris set_config';
  END IF;
END $$;

-- Role
INSERT INTO "Roles" (name)
SELECT v.name FROM (VALUES ('Admin'), ('Employee')) AS v(name)
WHERE NOT EXISTS (SELECT 1 FROM "Roles" r WHERE r.name = v.name);

-- Departemen
INSERT INTO department (name, description)
SELECT v.name, v.description
FROM (VALUES ('IT', 'Information Technology'), ('HR', 'Human Resources')) AS v(name, description)
WHERE NOT EXISTS (SELECT 1 FROM department d WHERE d.name = v.name AND d.deleted_at IS NULL);

-- Admin, hanya jika belum ada akun Admin sama sekali
INSERT INTO "Users" (username, email, password, role_id)
SELECT 'admin', 'admin@hris.com',
       crypt(current_setting('dummy.password'), gen_salt('bf', 10)),
       (SELECT id FROM "Roles" WHERE name = 'Admin' LIMIT 1)
WHERE NOT EXISTS (
  SELECT 1 FROM "Users" u JOIN "Roles" r ON r.id = u.role_id
  WHERE r.name = 'Admin' AND u.deleted_at IS NULL
);

-- Karyawan
INSERT INTO "Users" (username, email, password, role_id, department_id)
SELECT v.username, v.email,
       crypt(current_setting('dummy.password'), gen_salt('bf', 10)),
       (SELECT id FROM "Roles" WHERE name = 'Employee' LIMIT 1),
       (SELECT id FROM department WHERE name = v.dept AND deleted_at IS NULL LIMIT 1)
FROM (VALUES
  ('itlead',    'itlead@hris.com', 'IT'),
  ('johndoe',   'john@hris.com',   'IT'),
  ('rina',      'rina@hris.com',   'IT'),
  ('janesmith', 'jane@hris.com',   'HR'),
  ('budi',      'budi@hris.com',   'HR')
) AS v(username, email, dept)
WHERE NOT EXISTS (SELECT 1 FROM "Users" u WHERE u.email = v.email);

-- Head divisi (hanya jika departemen belum punya head)
UPDATE department d
SET head_id = u.id
FROM "Users" u
WHERE u.department_id = d.id
  AND u.deleted_at IS NULL
  AND d.deleted_at IS NULL
  AND d.head_id IS NULL
  AND ((d.name = 'IT' AND u.email = 'itlead@hris.com')
    OR (d.name = 'HR' AND u.email = 'jane@hris.com'));

-- Task dan komentar. due = selisih hari dari hari ini (negatif = lewat deadline).
CREATE TEMP TABLE dummy_task (
  dept text, title text, email text, status text, priority text, due int, comment text
) ON COMMIT DROP;

INSERT INTO dummy_task VALUES
  ('IT', 'Siapkan laptop karyawan baru',    'john@hris.com', 'todo',        'medium',  3, NULL),
  ('IT', 'Perbarui sertifikat SSL server',  'rina@hris.com', 'todo',        'high',   -1, NULL),
  ('IT', 'Backup database mingguan',        'john@hris.com', 'in_progress', 'high',    1, 'Backup penuh sedang berjalan.'),
  ('IT', 'Dokumentasi API absensi',         'rina@hris.com', 'review',      'low',     5, 'Draf sudah siap dicek.'),
  ('IT', 'Pasang printer lantai 2',         'john@hris.com', 'done',        'low',    -3, NULL),
  ('HR', 'Jadwalkan interview kandidat',    'budi@hris.com', 'todo',        'high',    2, NULL),
  ('HR', 'Rekap cuti bulan ini',            'budi@hris.com', 'in_progress', 'medium',  4, NULL),
  ('HR', 'Susun materi onboarding',         'budi@hris.com', 'review',      'medium', -2, NULL);

WITH new_task AS (
  INSERT INTO task (department_id, title, description, assignee_id, created_by,
                    status, priority, due_date, completed_at)
  SELECT d.id, t.title, 'Contoh task untuk divisi ' || d.name || '.', a.id, h.id,
         t.status, t.priority, current_date + t.due,
         CASE WHEN t.status = 'done' THEN now() END
  FROM dummy_task t
  JOIN department d ON d.name = t.dept AND d.deleted_at IS NULL
  JOIN "Users" h ON h.id = d.head_id AND h.department_id = d.id AND h.deleted_at IS NULL
  JOIN "Users" a ON a.email = t.email AND a.department_id = d.id AND a.deleted_at IS NULL
  WHERE NOT EXISTS (SELECT 1 FROM task x WHERE x.department_id = d.id AND x.title = t.title)
  RETURNING id, title, assignee_id
)
INSERT INTO task_comment (task_id, user_id, body)
SELECT n.id, n.assignee_id, t.comment
FROM new_task n
JOIN dummy_task t ON t.title = n.title
WHERE t.comment IS NOT NULL;

COMMIT;
