import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Users } from 'src/entity/users.entity';
import { EntityManager, In, IsNull, Not, Raw, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { containsPattern } from 'src/common/like';
import { PaginatedResult } from 'src/common/pagination.dto';
import { wibDate } from 'src/common/wib-time';
import { EmployeeProfile } from 'src/entity/employee-profile.entity';
import { contractEndRange } from 'src/profile/profile-rules';
import { UserListQueryDto } from './dto/users.dto';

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

  /** The database only has the hash of the token. */
  async findByResetToken(tokenHash: string): Promise<Users | null> {
    return this.usersRepository.findOne({
      where: { reset_password_token: tokenHash, deleted_at: IsNull() },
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

  /** Rows also have the end of the contract, so this list is only for an Admin. */
  async findFiltered(
    query: Partial<UserListQueryDto>,
    page: number = 1,
    limit: number = 10,
  ): Promise<PaginatedResult<Users & { contract_end: string | null }>> {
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
    if (query.department_id) {
      qb.andWhere('user.department_id = :department_id', { department_id: query.department_id });
    }
    if (query.search) {
      qb.andWhere(
        '(user.username ILIKE :search OR user.email ILIKE :search)',
        { search: containsPattern(query.search) },
      );
    }
    if (query.contract) {
      const { from, to } = contractEndRange(query.contract, wibDate(new Date()));
      qb.innerJoin(EmployeeProfile, 'profile', 'profile.user_id = user.id AND profile.contract_end <= :to', { to });
      if (from) qb.andWhere('profile.contract_end >= :from', { from });
      qb.orderBy('profile.contract_end', 'ASC');
    }

    const [users, total] = await qb
      .addOrderBy('user.username', 'ASC')
      .addOrderBy('user.id', 'ASC')
      // Every join has at most one row per user, so rows can be counted off directly.
      .offset((page - 1) * limit)
      .limit(limit)
      .getManyAndCount();

    return {
      data: await this.withContractEnd(users),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  private async withContractEnd(users: Users[]) {
    // Nothing else of the profile, which also has the salary.
    const profiles = await this.usersRepository.manager.find(EmployeeProfile, {
      select: { id: true, user_id: true, contract_end: true },
      where: { user_id: In(users.map(({ id }) => id)) },
    });
    const ends = new Map(profiles.map(({ user_id, contract_end }) => [user_id, contract_end]));
    return users.map((user) => Object.assign(user, { contract_end: ends.get(user.id) ?? null }));
  }
}
