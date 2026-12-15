import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FleetClient } from '../common/fleet.client';
import { MaintenanceTask, MaintenanceTaskSchema } from './task.schema';
import { InternalMaintenanceController, MaintenanceController } from './tasks.controller';
import { TasksService } from './tasks.service';

@Module({
  imports: [MongooseModule.forFeature([{ name: MaintenanceTask.name, schema: MaintenanceTaskSchema }])],
  controllers: [MaintenanceController, InternalMaintenanceController],
  providers: [TasksService, FleetClient],
  exports: [TasksService],
})
export class TasksModule {}
