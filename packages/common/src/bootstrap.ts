import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AllExceptionsFilter, ResponseInterceptor } from './nest';

/**
 * Same setup in every service: validation pipe, error filter, response interceptor, Swagger at /docs.
 * { rawBody: true } keeps the exact request bytes in req.rawBody (Buffer) for webhook signature checks.
 */
export async function createApp(module: any, title: string, options: { rawBody?: boolean } = {}) {
  const app = await NestFactory.create(module, { rawBody: options.rawBody ?? false });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new ResponseInterceptor());
  const doc = new DocumentBuilder().setTitle(title).setVersion('1.0')
    .addApiKey({ type: 'apiKey', in: 'header', name: 'x-internal-secret' }, 'internal')
    .addApiKey({ type: 'apiKey', in: 'header', name: 'x-user-id' }, 'user-id')
    .addApiKey({ type: 'apiKey', in: 'header', name: 'x-user-role' }, 'user-role')
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, doc));
  app.enableShutdownHooks();
  return app;
}

/** Listen on PORT (Render sets it) and log where. */
export async function listen(app: { listen: (p: number, h: string) => Promise<unknown> }, defaultPort: number, name: string) {
  const port = Number(process.env.PORT ?? defaultPort);
  await app.listen(port, '0.0.0.0');
  console.log(`${name} listening on :${port}  (docs: /docs)`);
}

/** Fail fast at startup with a clear message instead of a confusing error later. */
export function requireEnv(...names: string[]) {
  const missing = names.filter((n) => !process.env[n]);
  if (missing.length) throw new Error(`Missing env vars: ${missing.join(', ')} (see .env.example)`);
}
