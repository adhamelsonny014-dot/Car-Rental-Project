import { InternalSecretGuard } from '@app/common';
import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';
import { LoggingInterceptor } from './common/logging.interceptor';
import { HealthController } from './health/health.controller';
import { PricingModule } from './pricing/pricing.module';

@Module({
  imports: [
    MongooseModule.forRoot(process.env.MONGODB_URI!, { dbName: process.env.MONGODB_DB }),
    PricingModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: InternalSecretGuard },
    { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
  ],
})
export class AppModule {}
