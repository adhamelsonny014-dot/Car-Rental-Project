import { ResponseInterceptor } from '@app/common';
import { All, Controller, Get, NotFoundException, Param, Req, Res, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import { JwtAuthGuard, RolesGuard } from './guards';
import { proxy } from './proxy';
import { SERVICES, serviceUrl } from './routes';

@ApiExcludeController()
@Controller()
export class GatewayController {
  @Get('health')
  @UseInterceptors(ResponseInterceptor)
  health() {
    return { status: 'ok', service: 'api-gateway' };
  }

  /** Every service's status in one call (also handy to wake sleeping free-tier services before the demo). */
  @Get('api/health')
  @UseInterceptors(ResponseInterceptor)
  async allHealth() {
    const entries = await Promise.all(
      SERVICES.map(async (s) => {
        const ok = await fetch(`${serviceUrl(s)}/health`, { signal: AbortSignal.timeout(5000) }).then((r) => r.ok, () => false);
        return [s.name, ok ? 'up' : 'down'] as const;
      }),
    );
    return { status: entries.every(([, v]) => v === 'up') ? 'ok' : 'degraded', services: Object.fromEntries(entries) };
  }

  /** A service's OpenAPI doc for /docs: calls go through the gateway with a Bearer token; /internal is hidden. */
  @Get('docs-services/:name')
  async serviceDocs(@Param('name') name: string) {
    const s = SERVICES.find((x) => x.name === name);
    const doc: any = s && (await fetch(`${serviceUrl(s)}/docs-json`, { signal: AbortSignal.timeout(5000) }).then((r) => (r.ok ? r.json() : null), () => null));
    if (!doc?.openapi) throw new NotFoundException(`${name}-service is not running or has no /docs`);
    doc.servers = [{ url: '/api' }];
    doc.components = { ...doc.components, securitySchemes: { bearer: { type: 'http', scheme: 'bearer' } } };
    for (const path of Object.keys(doc.paths ?? {})) {
      if (path.startsWith('/internal')) delete doc.paths[path];
      else for (const op of Object.values<any>(doc.paths[path])) op.security = [{ bearer: [] }];
    }
    return doc;
  }

  @All('api/*path')
  @UseGuards(ThrottlerGuard, JwtAuthGuard, RolesGuard)
  forward(@Req() req: any, @Res() res: any) {
    return proxy(req, res);
  }
}
