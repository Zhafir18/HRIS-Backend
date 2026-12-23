import { Workbook, Worksheet } from 'exceljs';
import { LeaveType } from 'src/entity/leave-request.entity';
import { RecapDay, RecapSummary } from './attendance-recap';

export interface RecapEmployee {
  user: { id: string; username: string; email: string; department: string | null };
  summary: RecapSummary;
  days: RecapDay[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

const LEAVE_LABELS: Record<LeaveType, string> = {
  ANNUAL: 'Annual leave',
  SICK: 'Sick leave',
  UNPAID: 'Unpaid leave',
  OTHER: 'Other leave',
};

/** Excel keeps a time of day as a fraction of a day. */
const timeOfDay = (instant: Date | null): number | null =>
  instant && ((instant.getTime() + WIB_OFFSET_MS) % DAY_MS) / DAY_MS;

const noteFor = (day: RecapDay): string =>
  [
    day.holiday,
    day.leave_type && (day.status === 'Leave' ? '' : 'On approved leave: ') + LEAVE_LABELS[day.leave_type],
    day.no_check_out && 'No check-out',
  ]
    .filter(Boolean)
    .join(', ');

function finish(sheet: Worksheet) {
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2E4A88' } };
  header.alignment = { vertical: 'middle', wrapText: true };
  header.height = 32;
  sheet.views = [{ state: 'frozen', xSplit: 1, ySplit: 1 }];
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: sheet.columnCount } };
}

export async function buildWorkbook(employees: RecapEmployee[]): Promise<Buffer> {
  const workbook = new Workbook();

  const summary = workbook.addWorksheet('Summary');
  summary.columns = [
    { header: 'Employee', key: 'username', width: 26 },
    { header: 'Email', key: 'email', width: 30 },
    { header: 'Department', key: 'department', width: 18 },
    { header: 'Working days', key: 'work_days', width: 10 },
    { header: 'Present', key: 'present', width: 10 },
    { header: 'Late', key: 'late', width: 10 },
    { header: 'WFO', key: 'wfo', width: 10 },
    { header: 'WFH', key: 'wfh', width: 10 },
    ...Object.values(LeaveType).map((type) => ({ header: LEAVE_LABELS[type], key: type, width: 10 })),
    { header: 'Absent', key: 'absent', width: 10 },
    { header: 'Worked on days off', key: 'worked_days_off', width: 12 },
    { header: 'No check-out', key: 'no_check_out', width: 11 },
    { header: 'Total hours', key: 'hours', width: 11, style: { numFmt: '0.00' } },
    { header: 'Overtime hours', key: 'overtime_hours', width: 11, style: { numFmt: '0.00' } },
  ];
  for (const employee of employees) {
    const { leave, ...counts } = employee.summary;
    summary.addRow({ ...employee.user, ...counts, ...leave });
  }
  finish(summary);

  const daily = workbook.addWorksheet('Daily');
  daily.columns = [
    { header: 'Employee', key: 'username', width: 26 },
    { header: 'Department', key: 'department', width: 18 },
    { header: 'Date', key: 'date', width: 13, style: { numFmt: 'yyyy-mm-dd' } },
    { header: 'Day', key: 'day', width: 12 },
    { header: 'Status', key: 'status', width: 19 },
    { header: 'Check in', key: 'check_in', width: 10, style: { numFmt: 'hh:mm' } },
    { header: 'Check out', key: 'check_out', width: 10, style: { numFmt: 'hh:mm' } },
    { header: 'Hours', key: 'hours', width: 9, style: { numFmt: '0.00' } },
    { header: 'Work mode', key: 'work_mode', width: 10 },
    { header: 'Note', key: 'note', width: 40 },
  ];
  for (const { user, days } of employees) {
    for (const day of days) {
      const date = new Date(day.date);
      daily.addRow({
        username: user.username,
        department: user.department,
        date,
        day: date.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }),
        status: day.status,
        check_in: timeOfDay(day.check_in),
        check_out: timeOfDay(day.check_out),
        hours: day.hours,
        work_mode: day.work_mode,
        note: noteFor(day),
      });
    }
  }
  finish(daily);

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
