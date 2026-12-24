import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Users } from 'src/entity/users.entity';
import { EntityManager, IsNull, Not, Raw, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { containsPattern } from 'src/common/like';
import { PaginatedResult } from 'src/common/pagination.dto';

// Any fixed number will do, as long as no other advisory lock uses it.
const EMAIL_LOCK = 7_201_001;

const sameEmail = (email: string) =>
  Raw((column) => `LOWER(TRIM(${column})) = LOWER(TRIM(:email))`, { email });

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(Users)
    private readonly usersRepository: Repository<Users>,
  ) {}

  findAll(page: number = 1, limit: number = 10): Promise<PaginatedResult<Users>> {
    return this.findFiltered({}, page, limit);
  }

  async findByEmail(email: string): Promise<Users | null> {
    const users = await this.usersRepository.find({
      where: { email: sameEmail(email), deleted_at: IsNull() },
      select: ['id', 'email', 'password'],
      order: { created_at: 'ASC', id: 'ASC' },
    });
    // Old data can hold the same address twice: the exact spelling goes first,
    // so accounts that differ only in capitals can both still sign in.
    return users.find((user) => user.email === email) ?? users[0] ?? null;
  }

  async findByResetToken(token: string): Promise<Users | null> {
    return this.usersRepository.findOne({
      where: { reset_password_token: token, deleted_at: IsNull() },
      select: ['id', 'email', 'password', 'reset_password_expires'],
    });
  }

  async findOne(id: string): Promise<any> {
    const user = await this.usersRepository.findOne({
      where: { id },
      relations: ['role'],
      select: {
        id: true,
        username: true,
        email: true,
        role: {
          id: true,
          name: true,
        },
      },
    });

    if (!user) throw new NotFoundException(`User with id ${id} not found`);

    return user;
  }

  /** The signed-in user, with whether they lead their department. */
  async findMe(id: string) {
    const user = await this.findOne(id);
    const isHead = await this.usersRepository.exists({
      where: { id, department: { head_id: id } },
    });
    return { ...user, is_head: isHead };
  }

  async create(user: Partial<Users>): Promise<Users> {
    if (user.password) {
      user.password = await bcrypt.hash(user.password, 10);
    }
    return this.usersRepository.manager.transaction(async (manager) => {
      if (user.email) await this.claimEmail(manager, user.email);
      return manager.save(manager.create(Users, user));
    });
  }

  async update(id: string, user: Partial<Users>): Promise<Users> {
    if (user.password) {
      user.password = await bcrypt.hash(user.password, 10);
    }
    await this.usersRepository.manager.transaction(async (manager) => {
      if (user.email) await this.claimEmail(manager, user.email, id);
      await manager.update(Users, id, user);
    });
    return this.findOne(id);
  }

  /** The lock lasts until the transaction ends, so of two equal requests only one passes. */
  private async claimEmail(manager: EntityManager, email: string, ownId?: string): Promise<void> {
    await manager.query('SELECT pg_advisory_xact_lock($1)', [EMAIL_LOCK]);
    const isSame = { email: sameEmail(email) };
    // Keeping your own address is fine, also when old data has it twice:
    // otherwise an Admin could not edit such an account at all.
    if (ownId && (await manager.exists(Users, { where: { id: ownId, ...isSame } }))) return;

    const isTaken = await manager.exists(Users, {
      where: { ...isSame, deleted_at: IsNull(), ...(ownId ? { id: Not(ownId) } : {}) },
    });
    if (isTaken) throw new ConflictException('This email is already in use');
  }

  /** Every active user, for pickers. */
  findOptions(): Promise<Users[]> {
    return this.usersRepository.find({
      select: { id: true, username: true, email: true, department_id: true },
      where: { deleted_at: IsNull() },
      order: { username: 'ASC', id: 'ASC' },
    });
  }

  async remove(id: string): Promise<void> {
    const result = await this.usersRepository.update(id, {deleted_at: new Date()});
    if (result.affected === 0)
      throw new NotFoundException(`User with id ${id} not found`);
  }

  async findFiltered(
    query: {
      username?: string;
      email?: string;
      roleId?: string;
      search?: string;
    },
    page: number = 1,
    limit: number = 10,
  ): Promise<PaginatedResult<Users>> {
    const skip = (page - 1) * limit;

    const qb = this.usersRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.role', 'role')
      .andWhere('user.deleted_at IS NULL');

    if (query.username)
      qb.andWhere('user.username ILIKE :username', {
        username: containsPattern(query.username),
      });
    if (query.email)
      qb.andWhere('user.email ILIKE :email', { email: containsPattern(query.email) });
    if (query.roleId) qb.andWhere('role.id = :roleId', { roleId: query.roleId });
    if (query.search) {
      qb.andWhere(
        '(user.username ILIKE :search OR user.email ILIKE :search)',
        { search: containsPattern(query.search) },
      );
    }

    const [data, total] = await qb
      .orderBy('user.username', 'ASC')
      .addOrderBy('user.id', 'ASC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }
}
