import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, LessThanOrEqual, Repository } from 'typeorm';
import { wibDate } from 'src/common/wib-time';
import { EmployeeProfile } from 'src/entity/employee-profile.entity';
import { Users } from 'src/entity/users.entity';
import { ContractFilter, contractEndRange, contractProblem } from './profile-rules';
import { UpdateProfileDto } from './profile.dto';

const toView = (user_id: string, profile: EmployeeProfile | null) => ({
  user_id,
  position: profile?.position ?? null,
  join_date: profile?.join_date ?? null,
  phone: profile?.phone ?? null,
  emergency_name: profile?.emergency_name ?? null,
  emergency_phone: profile?.emergency_phone ?? null,
  contract_type: profile?.contract_type ?? null,
  contract_end: profile?.contract_end ?? null,
  base_salary: profile?.base_salary ?? null,
  tax_status: profile?.tax_status ?? null,
  bpjs_health: profile?.bpjs_health ?? true,
  bpjs_employment: profile?.bpjs_employment ?? true,
  bpjs_pension: profile?.bpjs_pension ?? true,
});

@Injectable()
export class ProfileService {
  constructor(
    @InjectRepository(EmployeeProfile)
    private readonly profiles: Repository<EmployeeProfile>,
  ) {}

  /** Contains the salary: only for an Admin or the person themself. */
  async find(userId: string) {
    const profile = await this.profiles.findOneBy({ user_id: userId });
    if (!profile && !(await this.profiles.manager.existsBy(Users, { id: userId }))) {
      throw new NotFoundException('Employee not found');
    }
    return toView(userId, profile);
  }

  /** Like find, for employees that are known to exist. */
  async findMany(userIds: string[]) {
    const profiles = await this.profiles.findBy({ user_id: In(userIds) });
    const byUser = new Map(profiles.map((profile) => [profile.user_id, profile]));
    return new Map(userIds.map((id) => [id, toView(id, byUser.get(id) ?? null)]));
  }

  async save(userId: string, changes: UpdateProfileDto) {
    await this.profiles.manager.transaction(async (manager) => {
      // Locking the employee also covers someone who has no profile row yet.
      const user = await manager.findOne(Users, { where: { id: userId }, lock: { mode: 'pessimistic_write' } });
      if (!user) throw new NotFoundException('Employee not found');

      const profile =
        (await manager.findOneBy(EmployeeProfile, { user_id: userId })) ??
        manager.create(EmployeeProfile, { user_id: userId });
      for (const [key, value] of Object.entries(changes)) {
        if (value !== undefined) profile[key] = value;
      }
      const problem = contractProblem(profile);
      if (problem) throw new BadRequestException(problem);
      await manager.save(profile);
    });
    return this.find(userId);
  }

  /** Active employees whose contract ends soon or has ended. */
  async contractsEnding() {
    const { to } = contractEndRange(ContractFilter.ATTENTION, wibDate(new Date()));
    const profiles = await this.profiles.find({
      where: {
        contract_end: LessThanOrEqual(to),
        user: { deleted_at: IsNull() },
      },
      relations: ['user'],
      order: { contract_end: 'ASC', id: 'ASC' },
    });
    return profiles.map(({ user, contract_end }) => ({
      user: { id: user.id, username: user.username },
      contract_end,
    }));
  }
}
