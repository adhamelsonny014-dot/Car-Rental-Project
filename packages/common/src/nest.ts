import {
  ArgumentsHost, CallHandler, CanActivate, Catch, createParamDecorator, ExceptionFilter, ExecutionContext,
  ForbiddenException, HttpException, HttpStatus, Injectable, Logger, NestInterceptor, SetMetadata,
  StreamableFile, UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { timingSafeEqual } from 'crypto';
import { map } from 'rxjs';
import { ApiError, Paginated } from './response';
import { CurrentUserData, INTERNAL_SECRET_HEADER, Role, USER_ID_HEADER, USER_ROLE_HEADER } from './roles';

const CODES: Record<number, string> = {
  400: 'BAD_REQUEST', 401: 'UNAUTHORIZED', 403: 'FORBIDDEN', 404: 'NOT_FOUND', 409: 'CONFLICT', 429: 'TOO_MANY_REQUESTS',
};

/** Every thrown error becomes `{ success: false, error: { code, message, details? }, path, timestamp }`. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly log = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost) {
    const req = host.switchToHttp().getRequest();
    const res = host.switchToHttp().getResponse();
    if (res.headersSent) return; // e.g. a stream (SSE) that already started
    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_ERROR';
    let message = 'Internal server error';
    let details: unknown;
    if (exception instanceof HttpException) {
      status = exception.getStatus();
      code = CODES[status] ?? 'ERROR';
      const body = exception.getResponse() as any;
      if (typeof body === 'string') message = body;
      else if (Array.isArray(body.message)) {
        code = 'VALIDATION_ERROR';
        message = 'Validation failed';
        details = body.message;
      } else {
        code = body.code ?? code;
        message = body.message ?? message;
        details = body.details;
      }
    } else {
      this.log.error(exception instanceof Error ? exception.stack : String(exception));
    }
    const payload: ApiError = { success: false, error: { code, message, ...(details !== undefined && { details }) }, path: req.url, timestamp: new Date().toISOString() };
    res.status(status).json(payload);
  }
}

/** Wraps returned values as `{ success: true, data, meta? }`. SSE streams and file downloads pass through. */
@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler) {
    if (Reflect.getMetadata('__sse__', ctx.getHandler())) return next.handle();
    return next.handle().pipe(
      map((v) =>
        v instanceof StreamableFile ? v
        : v instanceof Paginated ? { success: true, data: v.items, meta: v.meta }
        : { success: true, data: v ?? null },
      ),
    );
  }
}

const SKIP = 'skipInternalSecret';
/** Mark a route (e.g. /health) as callable without the internal secret. */
export const SkipInternalSecret = () => SetMetadata(SKIP, true);

/** Global guard in every service: only the gateway or another service (holding INTERNAL_SECRET) may call it. */
@Injectable()
export class InternalSecretGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext) {
    if (this.reflector.getAllAndOverride<boolean>(SKIP, [ctx.getHandler(), ctx.getClass()])) return true;
    const expected = Buffer.from(process.env.INTERNAL_SECRET ?? '');
    const got = Buffer.from(String(ctx.switchToHttp().getRequest().headers[INTERNAL_SECRET_HEADER] ?? ''));
    if (!expected.length || expected.length !== got.length || !timingSafeEqual(expected, got)) {
      throw new ForbiddenException('Direct access is not allowed; go through the API gateway');
    }
    return true;
  }
}

/** `@CurrentUser() user` -> { userId, role } (401 if missing). `@CurrentUser('userId') id` -> just the id. */
export const CurrentUser = createParamDecorator((field: keyof CurrentUserData | undefined, ctx: ExecutionContext) => {
  const h = ctx.switchToHttp().getRequest().headers;
  const user = { userId: h[USER_ID_HEADER], role: h[USER_ROLE_HEADER] as Role };
  if (!user.userId || !Object.values(Role).includes(user.role)) throw new UnauthorizedException('Login required');
  return field ? user[field] : user;
});

/** Same as CurrentUser but returns null for guests (public routes such as catalog pages). */
export const OptionalUser = createParamDecorator((_: unknown, ctx: ExecutionContext): CurrentUserData | null => {
  const h = ctx.switchToHttp().getRequest().headers;
  return h[USER_ID_HEADER] ? { userId: h[USER_ID_HEADER], role: h[USER_ROLE_HEADER] } : null;
});
