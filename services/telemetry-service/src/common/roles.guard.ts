import { Role, USER_ROLE_HEADER } from '@app/common';
import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

const ROLES_KEY = 'roles';

/** @Roles(Role.STAFF, Role.ADMIN) on a route or controller: only those roles may call it. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

/**
 * Guard (NestJS building block). Enforces staff/admin role rules from the gateway-verified x-user-role header.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!roles) return true;
    const role = ctx.switchToHttp().getRequest().headers[USER_ROLE_HEADER] as Role | undefined;
    if (!role) throw new UnauthorizedException('Login required');
    if (!roles.includes(role)) throw new ForbiddenException(`Only ${roles.join(' or ')} can do this`);
    return true;
  }
}
