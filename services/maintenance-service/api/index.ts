import { createApp, requireEnv } from '@app/common';
import { AppModule } from '../src/app.module';

let cachedHandler: ((req: unknown, res: unknown) => void) | null = null;

export default async function handler(req: unknown, res: unknown) {
  if (!cachedHandler) {
    requireEnv('MONGODB_URI', 'MONGODB_DB', 'INTERNAL_SECRET');
    const app = await createApp(AppModule, 'Maintenance Service');
    await app.init();
    cachedHandler = app.getHttpAdapter().getInstance();
  }
  return cachedHandler!(req, res);
}
