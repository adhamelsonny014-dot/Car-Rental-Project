import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { toJSON } from '../common/to-json';
import { TASK_STATUSES, TASK_TYPES, TaskStatus, TaskType } from './task-status';

@Schema({ _id: false })
export class ChecklistItem {
  @Prop({ required: true, trim: true })
  item!: string;

  @Prop({ required: true, default: false })
  ok!: boolean;
}

export const ChecklistItemSchema = SchemaFactory.createForClass(ChecklistItem);

@Schema({ timestamps: true, toJSON })
export class MaintenanceTask {
  @Prop({ required: true, index: true })
  vehicleId!: string;

  @Prop({ required: true, enum: TASK_TYPES })
  type!: TaskType;

  @Prop({ required: true, enum: TASK_STATUSES, default: 'scheduled', index: true })
  status!: TaskStatus;

  @Prop({ required: true })
  scheduledFor!: Date;

  @Prop({ type: [ChecklistItemSchema], default: [] })
  checklist!: ChecklistItem[];

  @Prop({ trim: true })
  notes?: string;

  @Prop({ min: 0 })
  odometerKm?: number;

  @Prop()
  completedAt?: Date;
}

export type MaintenanceTaskDocument = HydratedDocument<MaintenanceTask>;
export const MaintenanceTaskSchema = SchemaFactory.createForClass(MaintenanceTask);
MaintenanceTaskSchema.index({ vehicleId: 1, status: 1, completedAt: -1 });
