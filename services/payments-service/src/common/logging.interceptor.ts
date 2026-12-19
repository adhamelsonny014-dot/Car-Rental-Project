import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Observable, tap } from 'rxjs';

/** Logs method, path and duration of each request. Never logs headers or bodies (they hold secrets and card data). */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly log = new Logger('HTTP');

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const { method, url } = ctx.switchToHttp().getRequest();
    const started = Date.now();
    return next.handle().pipe(tap(() => this.log.log(`${method} ${url.split('?')[0]} ${Date.now() - started}ms`)));
  }
}
