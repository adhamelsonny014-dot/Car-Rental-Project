import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { tap } from 'rxjs';

/** Interceptor (NestJS building block): logs every request with its status and duration, e.g. "GET /vehicles 200 12ms". */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly log = new Logger('HTTP');

  intercept(ctx: ExecutionContext, next: CallHandler) {
    const req = ctx.switchToHttp().getRequest();
    const start = Date.now();
    const done = (status: number) => this.log.log(`${req.method} ${req.originalUrl} ${status} ${Date.now() - start}ms`);
    return next.handle().pipe(
      tap({
        next: () => done(ctx.switchToHttp().getResponse().statusCode),
        error: (e) => done(e?.status ?? 500),
      }),
    );
  }
}
