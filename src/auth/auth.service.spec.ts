import { InternalServerErrorException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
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

describe('AuthService.login', () => {
  const email = 'budi@example.com';
  let service: AuthService;
  let hash: string;
  const usersService = { findByEmail: jest.fn(), findByResetToken: jest.fn(), update: jest.fn() };

  beforeAll(async () => {
    hash = await bcrypt.hash('benar', 4);
  });

  beforeEach(() => {
    jest.resetAllMocks();
    usersService.findByEmail.mockImplementation(async (value) =>
      value.toLowerCase() === email ? { id: 'u1', email, password: hash } : null,
    );
    service = new AuthService(usersService as any, { sign: () => 'jwt' } as any, {} as any, {} as any);
  });

  afterEach(() => jest.restoreAllMocks());

  const fail = async (times: number, address = email) => {
    for (let i = 0; i < times; i++) {
      await expect(service.login(address, 'salah')).rejects.toThrow(UnauthorizedException);
    }
  };
  const blocked = { status: 429 };

  it('blocks an account after 10 wrong passwords, even with the right one', async () => {
    await fail(10);
    await expect(service.login(email, 'benar')).rejects.toMatchObject(blocked);
    await expect(service.login(' BUDI@example.com ', 'benar')).rejects.toMatchObject(blocked);
  });

  it('does not affect other accounts', async () => {
    await fail(10, 'lain@example.com');
    await expect(service.login(email, 'benar')).resolves.toEqual({ access_token: 'jwt' });
  });

  it('counts attempts sent at the same time', async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 30 }, () => service.login(email, 'salah')),
    );
    const checked = results.filter((r) => r.status === 'rejected' && r.reason.getStatus() === 401);
    expect(checked).toHaveLength(10);
  });

  it('starts over after a successful login', async () => {
    await fail(9);
    await service.login(email, 'benar');
    await fail(9);
    await expect(service.login(email, 'benar')).resolves.toEqual({ access_token: 'jwt' });
  });

  it('opens again after 15 minutes', async () => {
    const start = Date.now();
    await fail(10);
    jest.spyOn(Date, 'now').mockReturnValue(start + 16 * 60 * 1000);
    await expect(service.login(email, 'benar')).resolves.toEqual({ access_token: 'jwt' });
  });

  it('opens again after a password reset', async () => {
    await fail(10);
    usersService.findByResetToken.mockResolvedValue({
      id: 'u1',
      email,
      reset_password_expires: new Date(Date.now() + 60_000),
    });
    await service.resetPassword('token', 'benar');
    await expect(service.login(email, 'benar')).resolves.toEqual({ access_token: 'jwt' });
  });
});

describe('reset password link', () => {
  const user = { id: 'u1', email: 'a@b.c', reset_password_expires: new Date(Date.now() + 60_000) };
  const users = { findByEmail: jest.fn(), findByResetToken: jest.fn(), update: jest.fn() };
  const mail = { sendResetPasswordEmail: jest.fn() };

  it('is not in the database: only a hash that the link leads to', async () => {
    const service = new AuthService(users as any, {} as any, mail as any, {} as any);
    users.findByEmail.mockResolvedValue(user);
    users.findByResetToken.mockResolvedValue(user);

    await service.forgotPassword('a@b.c');
    const token = mail.sendResetPasswordEmail.mock.calls[0][1] as string;
    const stored = users.update.mock.calls[0][1].reset_password_token as string;
    expect(stored).toMatch(/^[0-9a-f]{64}$/);
    expect(stored).not.toBe(token);

    await service.resetPassword(token, 'baru12345');
    expect(users.findByResetToken).toHaveBeenCalledWith(stored);
  });
});
