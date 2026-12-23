import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateTaskAttachmentDto, SaveTaskDto, TaskBoardQueryDto } from './task.dto';

const UUID = 'a3bb189e-8bf9-4888-9912-ace4e6543002';

const invalidFields = async (cls: any, plain: object) =>
  (await validate(plainToInstance(cls, plain) as object)).map((e) => e.property);

describe('task DTOs', () => {
  const task = { title: 'Report', assignee_id: UUID };

  it('accepts a real due date and rejects an impossible one', async () => {
    expect(await invalidFields(SaveTaskDto, { ...task, due_date: '2028-02-29' })).toEqual([]);
    expect(await invalidFields(SaveTaskDto, { ...task, due_date: '2026-02-30' })).toEqual(['due_date']);
    expect(await invalidFields(SaveTaskDto, { ...task, due_date: '2026-02-29' })).toEqual(['due_date']);
  });

  it('requires a file name of at most 255 characters and bounded data', async () => {
    const file = { file_name: 'a.png', data: 'data:image/png;base64,AAAA' };
    expect(await invalidFields(CreateTaskAttachmentDto, file)).toEqual([]);
    for (const file_name of ['   ', 'a'.repeat(256), 'a\u0000.png', 5]) {
      expect(await invalidFields(CreateTaskAttachmentDto, { ...file, file_name })).toEqual(['file_name']);
    }
    const data = 'A'.repeat(4_194_304 + 100); // 3 MB of base64 plus the longest prefix
    expect(await invalidFields(CreateTaskAttachmentDto, { ...file, data })).toEqual([]);
    for (const bad of [undefined, 'A'.repeat(4_300_000)]) {
      expect(await invalidFields(CreateTaskAttachmentDto, { ...file, data: bad })).toEqual(['data']);
    }
  });

  it('lowercases uppercase UUIDs', () => {
    const upper = UUID.toUpperCase();
    expect(plainToInstance(SaveTaskDto, { ...task, assignee_id: upper }).assignee_id).toBe(UUID);
    const query = plainToInstance(TaskBoardQueryDto, { departmentId: upper, assigneeId: upper });
    expect(query.departmentId).toBe(UUID);
    expect(query.assigneeId).toBe(UUID);
  });

  it('leaves non-string ids for validation to reject', async () => {
    expect(await invalidFields(SaveTaskDto, { ...task, assignee_id: 5 })).toEqual(['assignee_id']);
    expect(await invalidFields(TaskBoardQueryDto, { departmentId: ['x'] })).toEqual(['departmentId']);
  });
});
