import { InternalSecretGuard } from '@app/common';
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from './auth/auth.module';
import { HealthController } from './health/health.controller';

@Module({
  imports: [
    // Every service has its OWN database (MONGODB_DB), on the shared Atlas cluster (MONGODB_URI).
    MongooseModule.forRoot(process.env.MONGODB_URI!, { dbName: process.env.MONGODB_DB }),
    AuthModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: InternalSecretGuard }],
})
export class AppModule {}
