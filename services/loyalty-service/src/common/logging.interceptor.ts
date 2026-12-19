import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { finalize, tap } from 'rxjs';

/**
 * Interceptor (NestJS building block): logs every request with its status and duration, e.g. "GET /loyalty/me 200 12ms".
 * An SSE stream never "finishes" on its own, so it is logged when it opens and again when the browser closes it.
 */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly log = new Logger('HTTP');

  intercept(ctx: ExecutionContext, next: CallHandler) {
    const req = ctx.switchToHttp().getRequest();
    const start = Date.now();
    if (Reflect.getMetadata('__sse__', ctx.getHandler())) {
      this.log.log(`SSE ${req.originalUrl.split('?')[0]} opened by ${req.headers['x-user-id']}`);
      return next.handle().pipe(finalize(() => this.log.log(`SSE ${req.originalUrl.split('?')[0]} closed after ${Math.round((Date.now() - start) / 1000)}s`)));
    }
    const done = (status: number) => this.log.log(`${req.method} ${req.originalUrl} ${status} ${Date.now() - start}ms`);
    return next.handle().pipe(
      tap({
        next: () => done(ctx.switchToHttp().getResponse().statusCode),
        error: (e) => done(e?.status ?? 500),
      }),
    );
  }
}
