import { InternalServerErrorException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { getRepositoryToken } from '@nestjs/typeorm';
import { IsNull } from 'typeorm';
import { AuthService } from './auth.service';
import { UsersService } from 'src/users/users.service';
import { MailService } from 'src/mail/mail.service';
import { Roles } from 'src/entity/roles.entity';

describe('AuthService.register', () => {
  const input = {
    username: 'budi',
    email: 'budi@example.com',
    password: 'rahasia123',
  };

  let service: AuthService;
  const usersService = { create: jest.fn() };
  const rolesRepository = { findOne: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    rolesRepository.findOne.mockResolvedValue({ id: 'employee-role-id', name: 'Employee' });
    usersService.create.mockImplementation(async (user) => user);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: usersService },
        { provide: JwtService, useValue: {} },
        { provide: MailService, useValue: {} },
        { provide: getRepositoryToken(Roles), useValue: rolesRepository },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('memberi role Employee tanpa departemen', async () => {
    await service.register(input);

    expect(rolesRepository.findOne).toHaveBeenCalledWith({
      where: { name: 'Employee', deleted_at: IsNull() },
    });
    expect(usersService.create).toHaveBeenCalledWith({
      ...input,
      role_id: 'employee-role-id',
    });
  });

  it('mengabaikan role_id dan department_id kiriman klien', async () => {
    await service.register({
      ...input,
      role_id: 'admin-role-id',
      department_id: 'it-department-id',
    } as typeof input);

    expect(usersService.create).toHaveBeenCalledWith({
      ...input,
      role_id: 'employee-role-id',
    });
  });

  it('menolak registrasi bila role Employee belum ada', async () => {
    rolesRepository.findOne.mockResolvedValue(null);

    await expect(service.register(input)).rejects.toThrow(InternalServerErrorException);
    expect(usersService.create).not.toHaveBeenCalled();
  });
});
