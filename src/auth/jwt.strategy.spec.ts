import { UnauthorizedException } from '@nestjs/common';
import { IsNull } from 'typeorm';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy', () => {
  it('ignores tokens of deleted accounts', async () => {
    const users = { findOne: jest.fn().mockResolvedValue(null) };
    const strategy = new JwtStrategy({ get: () => 'secret' } as any, users as any);

    await expect(strategy.validate({ id: 'u1' })).rejects.toThrow(UnauthorizedException);
    expect(users.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'u1', deleted_at: IsNull() } }),
    );
  });
});
