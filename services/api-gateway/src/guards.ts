import { CanActivate, ExecutionContext, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { identify, rolesFor } from './identity';
import { findService, isPublic, pathOf } from './routes';

/** Verifies the JWT (HS256, JWT_ACCESS_SECRET) and passes the user on as x-user-id / x-user-role headers. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    if (!findService(req.url)) throw new NotFoundException(`No service for ${pathOf(req.url)}`);
    const user = identify(req);
    if (isPublic(req.method, req.url)) return true; // a bad token on a public route = just a guest
    if (!user) throw new UnauthorizedException('Missing bearer token');
    if (user === 'invalid') throw new UnauthorizedException('Invalid or expired token');
    req.user = user;
    return true;
  }
}

/** Enforces ROLE_RULES from routes.ts. Runs after JwtAuthGuard. */
@Injectable()
export class RolesGuard implements CanActivate {
  canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const roles = rolesFor(req.url);
    if (roles && !roles.includes(req.user?.role)) throw new ForbiddenException(`Requires role: ${roles.join(' or ')}`);
    return true;
  }
}
