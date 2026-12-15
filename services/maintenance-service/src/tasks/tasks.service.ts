import { Paginated } from '@app/common';
import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { FleetClient } from '../common/fleet.client';
import { AutoInspectionDto, CompleteTaskDto, CreateTaskDto, ListTasksQuery, UpdateTaskDto } from './dto';
import { canTransitionTask } from './task-status';
import { MaintenanceTask, MaintenanceTaskDocument } from './task.schema';

const DEFAULT_INSPECTION_CHECKLIST = [
  { item: 'Engine oil & filter level', ok: false },
  { item: 'Tire tread depth & pressure', ok: false },
  { item: 'Brake pads & fluid', ok: false },
  { item: 'Lights, wipers & battery', ok: false },
];

@Injectable()
export class TasksService {
  private readonly log = new Logger(TasksService.name);

  constructor(
    @InjectModel(MaintenanceTask.name) private readonly tasks: Model<MaintenanceTaskDocument>,
    private readonly fleet: FleetClient,
  ) {}

  async create(dto: CreateTaskDto) {
    return this.tasks.create({
      ...dto,
      scheduledFor: new Date(dto.scheduledFor),
      status: 'scheduled',
      checklist: dto.checklist ?? [],
    });
  }

  async list(q: ListTasksQuery) {
    const filter: Record<string, unknown> = {};
    if (q.vehicleId) filter.vehicleId = q.vehicleId;
    if (q.status) filter.status = q.status;

    const [items, total] = await Promise.all([
      this.tasks
        .find(filter)
        .sort({ scheduledFor: -1, createdAt: -1 })
        .skip((q.page - 1) * q.limit)
        .limit(q.limit),
      this.tasks.countDocuments(filter),
    ]);
    return Paginated.of(items, total, q);
  }

  async update(id: string, dto: UpdateTaskDto) {
    const task = await this.findOrFail(id);
    if (task.status === 'done') {
      throw new ConflictException('Completed maintenance tasks cannot be modified');
    }
    if (dto.type !== undefined) task.type = dto.type;
    if (dto.scheduledFor !== undefined) task.scheduledFor = new Date(dto.scheduledFor);
    if (dto.checklist !== undefined) task.checklist = dto.checklist;
    if (dto.notes !== undefined) task.notes = dto.notes;
    if (dto.odometerKm !== undefined) task.odometerKm = dto.odometerKm;
    return task.save();
  }

  async start(id: string) {
    const task = await this.findOrFail(id);
    if (!canTransitionTask(task.status, 'in_progress')) {
      throw new ConflictException(`Cannot start task from status '${task.status}'`);
    }
    await this.fleet.setVehicleStatus(task.vehicleId, 'maintenance', `Maintenance task ${task.id} (${task.type}) started`);
    task.status = 'in_progress';
    return task.save();
  }

  async complete(id: string, dto?: CompleteTaskDto) {
    const task = await this.findOrFail(id);
    if (!canTransitionTask(task.status, 'done')) {
      throw new ConflictException(`Cannot complete task from status '${task.status}'`);
    }
    await this.fleet.setVehicleStatus(task.vehicleId, 'available', `Maintenance task ${task.id} (${task.type}) completed`);
    task.status = 'done';
    task.completedAt = new Date();
    if (dto?.checklist !== undefined) task.checklist = dto.checklist;
    if (dto?.notes !== undefined) task.notes = dto.notes;
    if (dto?.odometerKm !== undefined) task.odometerKm = dto.odometerKm;
    return task.save();
  }

  async publicStats() {
    const [totalTasks, scheduledCount, inProgressCount, doneCount, typeAgg, recentCompleted] = await Promise.all([
      this.tasks.countDocuments(),
      this.tasks.countDocuments({ status: 'scheduled' }),
      this.tasks.countDocuments({ status: 'in_progress' }),
      this.tasks.countDocuments({ status: 'done' }),
      this.tasks.aggregate<{ _id: string; count: number }>([{ $group: { _id: '$type', count: { $sum: 1 } } }]),
      this.tasks.find({ status: 'done' }).sort({ completedAt: -1 }).limit(5),
    ]);

    const byType = { oil: 0, tires: 0, inspection: 0, repair: 0 };
    for (const row of typeAgg) {
      if (row._id in byType) byType[row._id as keyof typeof byType] = row.count;
    }

    const activeVehicles = await this.tasks.distinct('vehicleId', { status: 'in_progress' });

    return {
      totalTasks,
      scheduledCount,
      inProgressCount,
      doneCount,
      vehiclesInMaintenance: activeVehicles.length,
      byType,
      recentCompleted,
    };
  }

  async publicVehicleHistory(vehicleId: string) {
    const tasks = await this.tasks.find({ vehicleId }).sort({ scheduledFor: -1, createdAt: -1 });
    const lastDone = tasks.find((t) => t.status === 'done');
    return {
      vehicleId,
      totalTasks: tasks.length,
      lastDoneOdometerKm: lastDone?.odometerKm ?? 0,
      lastCompletedAt: lastDone?.completedAt ?? null,
      tasks,
    };
  }

  async getLastDone(vehicleId: string) {
    const lastDone = await this.tasks
      .findOne({ vehicleId, status: 'done' })
      .sort({ completedAt: -1, createdAt: -1 });
    return {
      vehicleId,
      lastOdometerKm: lastDone?.odometerKm ?? 0,
      lastCompletedAt: lastDone?.completedAt ?? null,
    };
  }

  /**
   * Idempotent automatic inspection trigger from Telemetry when odometer crosses 10,000 km since last done task.
   * Attempts to set vehicle status to 'maintenance' in Fleet; if Fleet allows it, starts the task immediately.
   */
  async autoScheduleInspection(dto: AutoInspectionDto) {
    const existing = await this.tasks.findOne({
      vehicleId: dto.vehicleId,
      type: 'inspection',
      status: { $in: ['scheduled', 'in_progress'] },
    });
    if (existing) {
      return { created: false, task: existing };
    }

    let status: 'scheduled' | 'in_progress' = 'scheduled';
    try {
      await this.fleet.setVehicleStatus(
        dto.vehicleId,
        'maintenance',
        dto.notes ?? `Automatic 10,000 km inspection triggered at ${Math.round(dto.odometerKm)} km`,
      );
      status = 'in_progress';
    } catch (err: any) {
      this.log.warn(
        `Created scheduled inspection for ${dto.vehicleId}, but Fleet status did not transition: ${err?.message ?? err}`,
      );
    }

    const task = await this.tasks.create({
      vehicleId: dto.vehicleId,
      type: 'inspection',
      status,
      scheduledFor: new Date(),
      checklist: DEFAULT_INSPECTION_CHECKLIST,
      notes: dto.notes ?? `Auto-scheduled by telemetry at ${Math.round(dto.odometerKm)} km`,
      odometerKm: Math.round(dto.odometerKm),
    });

    return { created: true, task };
  }

  private async findOrFail(id: string) {
    const doc = await this.tasks.findById(id);
    if (!doc) throw new NotFoundException('Maintenance task not found');
    return doc;
  }
}
