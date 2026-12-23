-- Data dummy task board (PostgreSQL): hanya departemen dan task.
-- Tidak membuat atau mengubah akun. Task dibagikan bergiliran ke anggota
-- yang SUDAH ada di departemen; departemen tanpa anggota tidak diberi task.
-- Syarat: sql/task-board.sql sudah dijalankan. Aman dijalankan ulang.

BEGIN;

-- Departemen
INSERT INTO department (name, description)
SELECT v.name, v.description
FROM (VALUES
  ('IT',         'Information Technology'),
  ('HR',         'Human Resources'),
  ('Finance',    'Financial Department'),
  ('Operations', 'Operations and Logistics')
) AS v(name, description)
WHERE NOT EXISTS (SELECT 1 FROM department d WHERE d.name = v.name AND d.deleted_at IS NULL);

-- Task. due = selisih hari dari hari ini (negatif = lewat deadline).
CREATE TEMP TABLE dummy_task (
  dept text, no int, title text, status text, priority text, due int
) ON COMMIT DROP;

INSERT INTO dummy_task VALUES
  ('IT',         1, 'Siapkan laptop karyawan baru',   'todo',        'medium',  3),
  ('IT',         2, 'Perbarui sertifikat SSL server', 'todo',        'high',   -1),
  ('IT',         3, 'Backup database mingguan',       'in_progress', 'high',    1),
  ('IT',         4, 'Dokumentasi API absensi',        'review',      'low',     5),
  ('IT',         5, 'Pasang printer lantai 2',        'done',        'low',    -3),
  ('HR',         1, 'Jadwalkan interview kandidat',   'todo',        'high',    2),
  ('HR',         2, 'Rekap cuti bulan ini',           'in_progress', 'medium',  4),
  ('HR',         3, 'Susun materi onboarding',        'review',      'medium', -2),
  ('HR',         4, 'Arsipkan kontrak karyawan',      'done',        'low',    -5),
  ('Finance',    1, 'Rekonsiliasi kas bulanan',       'todo',        'high',    3),
  ('Finance',    2, 'Verifikasi klaim reimburse',     'in_progress', 'medium',  2),
  ('Finance',    3, 'Laporan pajak karyawan',         'review',      'high',    6),
  ('Operations', 1, 'Cek stok perlengkapan kantor',   'todo',        'low',     7),
  ('Operations', 2, 'Jadwal servis kendaraan',        'in_progress', 'medium', -1),
  ('Operations', 3, 'Perpanjang kontrak kebersihan',  'done',        'medium', -4);

-- Pemberi task = head departemen; jika belum ada head, anggota pertama.
WITH member AS (
  SELECT u.id, u.department_id,
         row_number() OVER (PARTITION BY u.department_id ORDER BY u.username, u.id) - 1 AS idx,
         count(*)     OVER (PARTITION BY u.department_id) AS total
  FROM "Users" u
  WHERE u.deleted_at IS NULL
)
INSERT INTO task (department_id, title, description, assignee_id, created_by,
                  status, priority, due_date, completed_at)
SELECT d.id, t.title, 'Contoh task untuk divisi ' || d.name || '.', m.id,
       COALESCE(h.id, first.id), t.status, t.priority, current_date + t.due,
       CASE WHEN t.status = 'done' THEN now() END
FROM dummy_task t
JOIN department d ON d.name = t.dept AND d.deleted_at IS NULL
JOIN member m     ON m.department_id = d.id AND m.idx = (t.no - 1) % m.total
JOIN member first ON first.department_id = d.id AND first.idx = 0
LEFT JOIN member h ON h.department_id = d.id AND h.id = d.head_id
WHERE NOT EXISTS (SELECT 1 FROM task x WHERE x.department_id = d.id AND x.title = t.title);

COMMIT;

-- Hasil: anggota = 0 berarti departemen itu tidak mendapat task.
SELECT d.name,
       (SELECT count(*) FROM "Users" u WHERE u.department_id = d.id AND u.deleted_at IS NULL) AS anggota,
       (SELECT count(*) FROM task t WHERE t.department_id = d.id AND t.deleted_at IS NULL)    AS task
FROM department d
WHERE d.deleted_at IS NULL
ORDER BY d.name;
