import { MigrationInterface, QueryRunner } from 'typeorm';

/** The tables as they were when the migrations started. */
export const TABLES = [
  'Roles',
  'attendance',
  'Users',
  'department',
  'announcement',
  'attendance_correction',
  'employee_profile',
  'holiday',
  'leave_allowance',
  'leave_request',
  'notification',
  'office',
  'overtime_request',
  'payroll_setting',
  'salary',
  'task',
  'task_attachment',
  'task_comment',
  'work_schedule',
];

const STATEMENTS = [
  `CREATE TABLE "Roles" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(50) NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP, CONSTRAINT "PK_efba48c6a0c7a9b6260f771b165" PRIMARY KEY ("id"))`,
  `CREATE TABLE "attendance" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "log_in_time" TIMESTAMP NOT NULL, "log_out_time" TIMESTAMP, "status" character varying NOT NULL, "work_mode" character varying, "latitude" numeric(10,8), "longitude" numeric(11,8), "location" character varying(100) NOT NULL, "face_recognition" text NOT NULL, "check_out_latitude" numeric(10,8), "check_out_longitude" numeric(11,8), "check_out_location" character varying(100), "check_out_photo" text, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP DEFAULT now(), "deleted_at" TIMESTAMP, CONSTRAINT "PK_ee0ffe42c1f1a01e72b725c0cb2" PRIMARY KEY ("id"))`,
  `CREATE TABLE "Users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "username" character varying(255) NOT NULL, "email" character varying(255) NOT NULL, "password" character varying(255) NOT NULL, "role_id" uuid, "department_id" uuid, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP, "reset_password_token" character varying(255), "reset_password_expires" TIMESTAMP, CONSTRAINT "PK_16d4f7d636df336db11d87413e3" PRIMARY KEY ("id"))`,
  `CREATE TABLE "department" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(100) NOT NULL, "description" text, "head_id" uuid, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP DEFAULT now(), "deleted_at" TIMESTAMP, CONSTRAINT "PK_9a2213262c1593bffb581e382f5" PRIMARY KEY ("id"))`,
  `CREATE TABLE "announcement" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "title" character varying(150) NOT NULL, "body" text NOT NULL, "department_id" uuid, "created_by" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_e0ef0550174fd1099a308fd18a0" PRIMARY KEY ("id"))`,
  `CREATE TABLE "attendance_correction" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "date" date NOT NULL, "reason" character varying(500) NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'PENDING', "review_notes" character varying(500), "reviewed_by" uuid, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "check_in" character(5) NOT NULL, "check_out" character(5) NOT NULL, "work_mode" character varying(10) NOT NULL, CONSTRAINT "PK_78dd08875e17578a3c8fe9b1b74" PRIMARY KEY ("id"))`,
  `CREATE TABLE "employee_profile" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "position" character varying(100), "join_date" date, "phone" character varying(30), "emergency_name" character varying(100), "emergency_phone" character varying(30), "contract_type" character varying(20), "contract_end" date, "base_salary" numeric(12,2), "tax_status" character varying(4), "bpjs_health" boolean NOT NULL DEFAULT true, "bpjs_employment" boolean NOT NULL DEFAULT true, "bpjs_pension" boolean NOT NULL DEFAULT true, CONSTRAINT "UQ_a77c72d9018156a965e2ca378a7" UNIQUE ("user_id"), CONSTRAINT "PK_ff6fbb46f0a78351950c41a5e66" PRIMARY KEY ("id"))`,
  `CREATE TABLE "holiday" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "date" date NOT NULL, "name" character varying(100) NOT NULL, CONSTRAINT "UQ_89b26e4ed3db8895b86c8df55e8" UNIQUE ("date"), CONSTRAINT "PK_3e7492c25f80418a7aad0aec053" PRIMARY KEY ("id"))`,
  `CREATE TABLE "leave_allowance" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "year" integer NOT NULL, "quota" integer NOT NULL, "adjustment" integer NOT NULL DEFAULT '0', CONSTRAINT "UQ_ebbac7e08f0a971520e686175ae" UNIQUE ("user_id", "year"), CONSTRAINT "PK_7bee2aeffa27e97c9552bec6536" PRIMARY KEY ("id"))`,
  `CREATE TYPE "public"."leave_request_type_enum" AS ENUM('ANNUAL', 'SICK', 'UNPAID', 'OTHER')`,
  `CREATE TYPE "public"."leave_request_status_enum" AS ENUM('PENDING', 'APPROVED', 'REJECTED')`,
  `CREATE TABLE "leave_request" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "start_date" date NOT NULL, "end_date" date NOT NULL, "type" "public"."leave_request_type_enum" NOT NULL DEFAULT 'ANNUAL', "reason" text NOT NULL, "status" "public"."leave_request_status_enum" NOT NULL DEFAULT 'PENDING', "admin_notes" text, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_6f6ed3822203a4e10a5753368db" PRIMARY KEY ("id"))`,
  `CREATE TABLE "notification" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "title" character varying(255) NOT NULL, "message" text NOT NULL, "is_read" boolean NOT NULL DEFAULT false, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_705b6c7cdf9b2c2ff7ac7872cb7" PRIMARY KEY ("id"))`,
  `CREATE TABLE "office" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(100) NOT NULL, "latitude" numeric(10,8) NOT NULL, "longitude" numeric(11,8) NOT NULL, "radius" integer NOT NULL DEFAULT '100', "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP DEFAULT now(), "deleted_at" TIMESTAMP, CONSTRAINT "PK_200185316ba169fda17e3b6ba00" PRIMARY KEY ("id"))`,
  `CREATE TABLE "overtime_request" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "date" date NOT NULL, "reason" character varying(500) NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'PENDING', "review_notes" character varying(500), "reviewed_by" uuid, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "start_time" character(5) NOT NULL, "end_time" character(5) NOT NULL, "hours" numeric(4,2) NOT NULL, CONSTRAINT "PK_ed27e3ef1c553fba41969ffeee5" PRIMARY KEY ("id"))`,
  `CREATE TABLE "payroll_setting" ("id" integer NOT NULL, "overtime_rate" numeric(12,2) NOT NULL DEFAULT '0', "health_wage_cap" numeric(12,2) NOT NULL DEFAULT '12000000', "pension_wage_cap" numeric(12,2) NOT NULL DEFAULT '11086300', "jkk_rate" numeric(4,2) NOT NULL DEFAULT '0.24', CONSTRAINT "PK_14882c1d3c0571298a18a8c0acb" PRIMARY KEY ("id"))`,
  `CREATE TYPE "public"."salary_status_enum" AS ENUM('PENDING', 'PAID')`,
  `CREATE TABLE "salary" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "amount" numeric(12,2) NOT NULL, "base_salary" numeric(12,2), "items" jsonb, "attendance" jsonb, "tax" jsonb, "paid_at" TIMESTAMP, "month" integer NOT NULL, "year" integer NOT NULL, "status" "public"."salary_status_enum" NOT NULL DEFAULT 'PENDING', "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_3ac75d9585433a6264e618a6503" PRIMARY KEY ("id"))`,
  `CREATE TABLE "task" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "department_id" uuid NOT NULL, "title" character varying(150) NOT NULL, "description" text, "assignee_id" uuid NOT NULL, "created_by" uuid NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'todo', "priority" character varying(10) NOT NULL DEFAULT 'medium', "due_date" date, "due_soon_notified_for" date, "overdue_notified_for" date, "completed_at" TIMESTAMP, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP, CONSTRAINT "PK_fb213f79ee45060ba925ecd576e" PRIMARY KEY ("id"))`,
  `CREATE TABLE "task_attachment" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "task_id" uuid NOT NULL, "uploaded_by" uuid NOT NULL, "file_name" character varying(255) NOT NULL, "mime_type" character varying(100) NOT NULL, "size" integer NOT NULL, "data" text NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP, CONSTRAINT "PK_b9dd4c7184d6c02636decffa219" PRIMARY KEY ("id"))`,
  `CREATE TABLE "task_comment" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "task_id" uuid NOT NULL, "user_id" uuid NOT NULL, "body" text NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP, CONSTRAINT "PK_28da4411b195bfc3c451cfa21ff" PRIMARY KEY ("id"))`,
  `CREATE TABLE "work_schedule" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "effective_from" date NOT NULL, "start_time" character(5) NOT NULL, "end_time" character(5) NOT NULL, "grace_minutes" integer NOT NULL DEFAULT '0', "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_c7ba3b8403b869e2a91bc8d4485" UNIQUE ("effective_from"), CONSTRAINT "PK_ef53f40c47a666ad8cf8c988003" PRIMARY KEY ("id"))`,
  `ALTER TABLE "attendance" ADD CONSTRAINT "FK_0bedbcc8d5f9b9ec4979f519597" FOREIGN KEY ("user_id") REFERENCES "Users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
  `ALTER TABLE "Users" ADD CONSTRAINT "FK_3bad667ed90ba9cb4c834118416" FOREIGN KEY ("role_id") REFERENCES "Roles"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
  `ALTER TABLE "Users" ADD CONSTRAINT "FK_c103b87c228bb8a749773e1a524" FOREIGN KEY ("department_id") REFERENCES "department"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
  `ALTER TABLE "announcement" ADD CONSTRAINT "FK_e1a68cead45cd4cc500c0d6490f" FOREIGN KEY ("department_id") REFERENCES "department"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  `ALTER TABLE "announcement" ADD CONSTRAINT "FK_fe5d32830699f3228d4520c8810" FOREIGN KEY ("created_by") REFERENCES "Users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
  `ALTER TABLE "attendance_correction" ADD CONSTRAINT "FK_f3696afac37aff1718cc97c2da7" FOREIGN KEY ("user_id") REFERENCES "Users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
  `ALTER TABLE "employee_profile" ADD CONSTRAINT "FK_a77c72d9018156a965e2ca378a7" FOREIGN KEY ("user_id") REFERENCES "Users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
  `ALTER TABLE "leave_allowance" ADD CONSTRAINT "FK_4bfbef61b0ee3fc7c7ea55b6ff7" FOREIGN KEY ("user_id") REFERENCES "Users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
  `ALTER TABLE "leave_request" ADD CONSTRAINT "FK_ca87476ed904ae66d64f4218602" FOREIGN KEY ("user_id") REFERENCES "Users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
  `ALTER TABLE "notification" ADD CONSTRAINT "FK_928b7aa1754e08e1ed7052cb9d8" FOREIGN KEY ("user_id") REFERENCES "Users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
  `ALTER TABLE "overtime_request" ADD CONSTRAINT "FK_38de8bc650056652768a64807f1" FOREIGN KEY ("user_id") REFERENCES "Users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
  `ALTER TABLE "salary" ADD CONSTRAINT "FK_b1fcc1b2b87e268f3f5a904c569" FOREIGN KEY ("user_id") REFERENCES "Users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
  `ALTER TABLE "task" ADD CONSTRAINT "FK_64ce32127871295868fa80d03ad" FOREIGN KEY ("department_id") REFERENCES "department"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
  `ALTER TABLE "task" ADD CONSTRAINT "FK_75114a0b55080c15694f3d40ec9" FOREIGN KEY ("assignee_id") REFERENCES "Users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
  `ALTER TABLE "task" ADD CONSTRAINT "FK_7126a406a07736826b7988ae207" FOREIGN KEY ("created_by") REFERENCES "Users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
  `ALTER TABLE "task_attachment" ADD CONSTRAINT "FK_81bb33ae540bb0e3fc7fc4f9669" FOREIGN KEY ("task_id") REFERENCES "task"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
  `ALTER TABLE "task_attachment" ADD CONSTRAINT "FK_e3b2b22c83a7590b2e7fe4b0b47" FOREIGN KEY ("uploaded_by") REFERENCES "Users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
  `ALTER TABLE "task_comment" ADD CONSTRAINT "FK_55866536e2125e25624db4d963b" FOREIGN KEY ("task_id") REFERENCES "task"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
  `ALTER TABLE "task_comment" ADD CONSTRAINT "FK_42dad5d624ed3008880f73b60bc" FOREIGN KEY ("user_id") REFERENCES "Users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
];

/** Until now TypeORM made these tables by itself, so a database in use already has them. */
export class Base1766534400000 implements MigrationInterface {
  name = 'Base1766534400000';

  async up(runner: QueryRunner): Promise<void> {
    const rows: { name: string }[] = await runner.query(
      'SELECT tablename AS name FROM pg_tables WHERE schemaname = current_schema()',
    );
    const existing = new Set(rows.map(({ name }) => name));
    const missing = TABLES.filter((name) => !existing.has(name));
    if (missing.length === 0) return;
    if (missing.length < TABLES.length) {
      throw new Error(`This database is behind: it has no ${missing.join(', ')}. See DEPLOY.md, "Perubahan database".`);
    }
    for (const statement of STATEMENTS) await runner.query(statement);
  }

  down(): Promise<void> {
    return Promise.reject(new Error('The first migration cannot be undone: that would delete all data'));
  }
}
