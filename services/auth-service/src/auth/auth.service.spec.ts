import { Role } from '@app/common';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { Types } from 'mongoose';
import { AuthService } from './auth.service';

const adminId = new Types.ObjectId();
const admin = { userId: String(adminId), role: Role.ADMIN };

function setup(tokenRecord: any = null) {
  const users: any = { findById: jest.fn() };
  const tokens: any = {
    findOne: jest.fn().mockResolvedValue(tokenRecord),
    updateMany: jest.fn().mockResolvedValue({}),
  };
  return { service: new AuthService(users, tokens), users, tokens };
}

describe('AuthService', () => {
  it('an admin cannot demote or disable themself (ids arrive as ObjectId from the pipe)', async () => {
    const { service } = setup();
    await expect(service.setRole(admin, adminId as any, Role.CUSTOMER)).rejects.toThrow(BadRequestException);
    await expect(service.setStatus(admin, adminId as any, 'disabled')).rejects.toThrow(BadRequestException);
  });

  it('a reused ROTATED refresh token ends every session (theft)', async () => {
    const { service, tokens } = setup({ userId: 'u1', expiresAt: new Date(Date.now() + 60_000), revokedAt: new Date(), rotated: true });
    await expect(service.refresh('t')).rejects.toThrow(UnauthorizedException);
    expect(tokens.updateMany).toHaveBeenCalledWith({ userId: 'u1', revokedAt: null }, expect.anything());
  });

  it('an old token revoked by logout / password change is just refused', async () => {
    const { service, tokens } = setup({ userId: 'u1', expiresAt: new Date(Date.now() + 60_000), revokedAt: new Date(), rotated: false });
    await expect(service.refresh('t')).rejects.toThrow(UnauthorizedException);
    expect(tokens.updateMany).not.toHaveBeenCalled();
  });
});
