import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { Department } from 'src/entity/department.entity';
import { Users } from 'src/entity/users.entity';
import { Task } from 'src/entity/task.entity';

@Injectable()
export class DepartmentService {
  constructor(
    @InjectRepository(Department)
    private readonly departmentRepository: Repository<Department>,
    @InjectRepository(Users)
    private readonly usersRepository: Repository<Users>,
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
  ) {}

  async findMembers(id: string): Promise<{ id: string; username: string }[]> {
    await this.findOne(id);
    const users = await this.usersRepository.find({
      where: { department_id: id, deleted_at: IsNull() },
      order: { username: 'ASC' },
    });
    return users.map(({ id, username }) => ({ id, username }));
  }

  async findAll(): Promise<Department[]> {
    return this.departmentRepository.find();
  }

  async findOne(id: string): Promise<Department> {
    const department = await this.departmentRepository.findOne({ where: { id } });
    if (!department) {
      throw new NotFoundException(`Department with id ${id} not found`);
    }
    return department;
  }

  async create(data: Partial<Department>): Promise<Department> {
    const department = this.departmentRepository.create(data);
    return this.departmentRepository.save(department);
  }

  async update(id: string, data: Partial<Department>): Promise<Department> {
    const department = await this.findOne(id);
    if (data.head_id) {
      const member = await this.usersRepository.findOne({
        where: { id: data.head_id, department_id: id, deleted_at: IsNull() },
      });
      if (!member) throw new BadRequestException('Head must be a member of this department');
    }
    Object.assign(department, data);
    department.updated_at = new Date();
    return this.departmentRepository.save(department);
  }

  async remove(id: string): Promise<void> {
    const department = await this.findOne(id);
    // Soft-deleted tasks count too: their rows still reference the department.
    if (await this.taskRepository.count({ where: { department_id: id } })) {
      throw new ConflictException('This department still has tasks and cannot be deleted');
    }
    // Likewise for users: deleted_at is a plain column, so this counts soft-deleted rows too.
    if (await this.usersRepository.count({ where: { department_id: id } })) {
      throw new ConflictException('This department still has users and cannot be deleted');
    }
    await this.departmentRepository.remove(department);
  }
}
