import { IsNull } from 'typeorm';
import { UsersService } from './users.service';

describe('UsersService', () => {
  it('pages users in a stable order: username, then id', async () => {
    const qb: any = {};
    for (const method of ['leftJoinAndSelect', 'andWhere', 'addOrderBy', 'offset', 'limit']) {
      qb[method] = jest.fn(() => qb);
    }
    qb.getManyAndCount = jest.fn().mockResolvedValue([[], 25]);
    const service = new UsersService({ createQueryBuilder: () => qb, manager: { find: async () => [] } } as any);

    await expect(service.findFiltered({}, 2, 10)).resolves.toMatchObject({ total: 25, totalPages: 3 });

    expect(qb.addOrderBy.mock.calls).toEqual([
      ['user.username', 'ASC'],
      ['user.id', 'ASC'],
    ]);
    expect(qb.offset).toHaveBeenCalledWith(10);
    expect(qb.limit).toHaveBeenCalledWith(10);
  });

  it('does not find deleted accounts for login or password reset', async () => {
    const repository = { find: jest.fn().mockResolvedValue([]), findOne: jest.fn().mockResolvedValue(null) };
    const service = new UsersService(repository as any);

    await expect(service.findByEmail('budi@example.com')).resolves.toBeNull();
    await service.findByResetToken('token');

    expect(repository.find.mock.calls[0][0].where).toMatchObject({ deleted_at: IsNull() });
    expect(repository.findOne.mock.calls[0][0].where).toEqual({
      reset_password_token: 'token',
      deleted_at: IsNull(),
    });
  });

  it('prefers the exact spelling when old accounts share an address', async () => {
    const [older, newer] = [{ id: '1', email: 'Budi@example.com' }, { id: '2', email: 'budi@example.com' }];
    const service = new UsersService({ find: async () => [older, newer] } as any);

    await expect(service.findByEmail('budi@example.com')).resolves.toBe(newer);
    await expect(service.findByEmail('BUDI@example.com')).resolves.toBe(older);
  });
});
