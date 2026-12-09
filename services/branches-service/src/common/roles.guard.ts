import { Role, USER_ROLE_HEADER } from '@app/common';
import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

const ROLES_KEY = 'roles';

/** @Roles(Role.STAFF, Role.ADMIN) on a route or controller: only those roles may call it. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

/**
 * Guard (NestJS building block). The gateway lets any logged-in user reach POST/PATCH/DELETE here,
 * so staff-only rules are enforced in this service from the verified x-user-role header.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext) {
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!roles) return true;
    const role = ctx.switchToHttp().getRequest().headers[USER_ROLE_HEADER];
    if (!role) throw new UnauthorizedException('Login required');
    if (!roles.includes(role)) throw new ForbiddenException(`Only ${roles.join(' or ')} can do this`);
    return true;
  }
}
