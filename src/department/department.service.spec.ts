import { BadRequestException, ConflictException, ParseUUIDPipe } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DepartmentController } from './department.controller';
import { DepartmentService } from './department.service';
import { UpdateDepartmentDto } from './dto/department.dto';

function setup({ member = null as any, taskCount = 0, members = [] as any[], userCount = 0 } = {}) {
  const departments = {
    findOne: jest.fn().mockResolvedValue({ id: 'd1', name: 'IT', head_id: null }),
    save: jest.fn(async (v) => v),
    remove: jest.fn(),
  };
  const users = {
    findOne: jest.fn().mockResolvedValue(member),
    find: jest.fn().mockResolvedValue(members),
    count: jest.fn().mockResolvedValue(userCount),
  };
  const tasks = { count: jest.fn().mockResolvedValue(taskCount) };
  const service = new DepartmentService(departments as any, users as any, tasks as any);
  return { service, departments, users, tasks };
}

describe('DepartmentService', () => {
  it('accepts a head who is a member', async () => {
    const { service } = setup({ member: { id: 'u1' } });
    await expect(service.update('d1', { head_id: 'u1' })).resolves.toMatchObject({ head_id: 'u1' });
  });

  it('rejects a head from outside the department', async () => {
    const { service } = setup();
    await expect(service.update('d1', { head_id: 'u9' })).rejects.toThrow(BadRequestException);
  });

  it('clears the head without a membership lookup', async () => {
    const { service, users } = setup();
    await expect(service.update('d1', { head_id: null })).resolves.toMatchObject({ head_id: null });
    expect(users.findOne).not.toHaveBeenCalled();
  });

  it('lists members as id and username only', async () => {
    const { service } = setup({ members: [{ id: 'u1', username: 'ana', email: 'a@x.test' }] });
    await expect(service.findMembers('d1')).resolves.toStrictEqual([{ id: 'u1', username: 'ana' }]);
  });

  it('refuses to delete a department that still has tasks', async () => {
    const { service, departments } = setup({ taskCount: 2 });
    await expect(service.remove('d1')).rejects.toThrow(ConflictException);
    expect(departments.remove).not.toHaveBeenCalled();
  });

  it('counts soft-deleted tasks too before deleting', async () => {
    const { service, departments, tasks } = setup();
    await service.remove('d1');
    expect(tasks.count).toHaveBeenCalledWith({ where: { department_id: 'd1' } });
    expect(departments.remove).toHaveBeenCalled();
  });

  it('refuses to delete a department that still has users, soft-deleted included', async () => {
    const { service, departments, users } = setup({ userCount: 1 });
    await expect(service.remove('d1')).rejects.toThrow(
      new ConflictException('This department still has users and cannot be deleted'),
    );
    // No deleted_at filter: soft-deleted rows still reference the department.
    expect(users.count).toHaveBeenCalledWith({ where: { department_id: 'd1' } });
    expect(departments.remove).not.toHaveBeenCalled();
  });
});

describe('UpdateDepartmentDto', () => {
  const UUID = 'a3bb189e-8bf9-4888-9912-ace4e6543002';
  const invalidFields = async (plain: object) =>
    (await validate(plainToInstance(UpdateDepartmentDto, plain))).map((e) => e.property);

  it('lowercases an uppercase head_id', () => {
    const dto = plainToInstance(UpdateDepartmentDto, { head_id: UUID.toUpperCase() });
    expect(dto.head_id).toBe(UUID);
  });

  it('accepts null and rejects anything that is not a UUID', async () => {
    expect(await invalidFields({ head_id: null })).toEqual([]);
    expect(await invalidFields({ head_id: 'abc' })).toEqual(['head_id']);
    expect(await invalidFields({ head_id: 5 })).toEqual(['head_id']);
  });
});

describe('DepartmentController', () => {
  it.each(['findOne', 'findMembers', 'update', 'remove'])('validates the id param of %s', (method) => {
    const args = Reflect.getMetadata(ROUTE_ARGS_METADATA, DepartmentController, method);
    const id = Object.values<any>(args).find((a) => a.data === 'id');
    expect(id.pipes).toContain(ParseUUIDPipe);
  });
});
