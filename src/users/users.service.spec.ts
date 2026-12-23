import { IsNull } from 'typeorm';
import { UsersService } from './users.service';

describe('UsersService', () => {
  it('pages users in a stable order: username, then id', async () => {
    const qb: any = {};
    for (const method of ['leftJoinAndSelect', 'andWhere', 'orderBy', 'addOrderBy', 'skip', 'take']) {
      qb[method] = jest.fn(() => qb);
    }
    qb.getManyAndCount = jest.fn().mockResolvedValue([[], 25]);
    const service = new UsersService({ createQueryBuilder: () => qb } as any);

    await expect(service.findAll(2, 10)).resolves.toMatchObject({ total: 25, totalPages: 3 });

    expect(qb.orderBy).toHaveBeenCalledWith('user.username', 'ASC');
    expect(qb.addOrderBy).toHaveBeenCalledWith('user.id', 'ASC');
    expect(qb.skip).toHaveBeenCalledWith(10);
    expect(qb.take).toHaveBeenCalledWith(10);
  });

  it('does not find deleted accounts for login or password reset', async () => {
    const repository = { findOne: jest.fn().mockResolvedValue(null) };
    const service = new UsersService(repository as any);

    await service.findByEmail('budi@example.com');
    await service.findByResetToken('token');

    expect(repository.findOne.mock.calls.map(([options]) => options.where)).toEqual([
      { email: 'budi@example.com', deleted_at: IsNull() },
      { reset_password_token: 'token', deleted_at: IsNull() },
    ]);
  });
});
