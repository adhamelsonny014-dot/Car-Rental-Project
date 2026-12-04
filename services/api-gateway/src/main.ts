import { AllExceptionsFilter, listen, requireEnv } from '@app/common';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Duplex } from 'stream';
import { AppModule } from './app.module';
import { identify, rolesFor } from './identity';
import { proxy } from './proxy';
import { findService, isPublic, pathOf, SERVICES } from './routes';

async function bootstrap() {
  requireEnv('JWT_ACCESS_SECRET', 'INTERNAL_SECRET');
  // bodyParser off: the proxy streams the raw body (JSON, uploads, webhook bytes for signature checks).
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.enableCors({ origin: (process.env.CORS_ORIGIN ?? 'http://localhost:3000').split(',').map((o) => o.trim()) });
  app.useGlobalFilters(new AllExceptionsFilter());

  const log = new Logger('HTTP');
  app.use((req: any, res: any, next: () => void) => {
    const start = Date.now();
    res.on('finish', () => log.log(`${req.method} ${pathOf(req.originalUrl)} ${res.statusCode} ${Date.now() - start}ms user=${req.user?.sub ?? '-'}`));
    next();
  });

  const hub = SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('Car Rental API').build());
  SwaggerModule.setup('docs', app, hub, {
    explorer: true,
    swaggerOptions: { urls: SERVICES.map((s) => ({ name: `${s.name}-service`, url: `/docs-services/${s.name}` })) },
  });

  // WebSockets: same routing table and same JWT / role rules, checked once on the handshake (token as ?token=).
  app.getHttpServer().on('upgrade', (req: any, socket: Duplex, head: Buffer) => {
    const user = identify(req);
    const deny = (status: string) => {
      socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
      log.warn(`WS ${pathOf(req.url)} ${status}`);
    };
    if (!req.url.startsWith('/api/') || !findService(req.url)) return deny('404 Not Found');
    if (!isPublic('GET', req.url) && (!user || user === 'invalid')) return deny('401 Unauthorized');
    const roles = rolesFor(req.url);
    if (roles && (!user || user === 'invalid' || !roles.includes(user.role))) return deny('403 Forbidden');
    log.log(`WS ${pathOf(req.url)} upgrade user=${user && user !== 'invalid' ? user.sub : '-'}`);
    proxy.upgrade(req, socket as any, head);
  });

  await listen(app, 8080, 'api-gateway');
}
bootstrap();
