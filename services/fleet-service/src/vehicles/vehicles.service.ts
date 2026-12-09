import { Paginated } from '@app/common';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { BranchesClient, ReviewsClient } from './clients';
import { CreateVehicleDto, ListVehiclesQuery, UpdateVehicleDto, WaitlistQuery } from './dto';
import { IN_USE, VehicleStatus, canTransition, statusesThatCanBecome } from './vehicle-status';
import { Vehicle, VehicleDocument } from './vehicle.schema';
import { WaitlistService } from './waitlist.service';

const notFound = () => new NotFoundException({ code: 'VEHICLE_NOT_FOUND', message: 'Vehicle not found' });
const badTransition = (from: string, to: string) =>
  new ConflictException({ code: 'INVALID_STATUS_CHANGE', message: `A ${from} car cannot become ${to}` });

/** Service (NestJS building block): every fleet rule lives here. */
@Injectable()
export class VehiclesService {
  constructor(
    @InjectModel(Vehicle.name) private readonly vehicles: Model<Vehicle>,
    private readonly branches: BranchesClient,
    private readonly reviews: ReviewsClient,
    private readonly waitlist: WaitlistService<VehicleDocument>,
  ) {}

  async list(q: ListVehiclesQuery) {
    const filter = { ...(q.category && { category: q.category }), ...(q.branchId && { branchId: q.branchId }), ...(q.status && { status: q.status }) };
    const [items, total] = await Promise.all([
      this.vehicles.find(filter).sort({ dailyRate: 1, _id: 1 }).skip(q.skip).limit(q.limit),
      this.vehicles.countDocuments(filter),
    ]);
    return Paginated.of(items, total, q);
  }

  async get(id: string) {
    const v = await this.vehicles.findById(id);
    if (!v) throw notFound();
    return v;
  }

  /** Public car page: the car plus its rating from Member 6's Reviews service. */
  async details(id: string) {
    const v = await this.get(id);
    const rating = await this.reviews.summary(id);
    return { ...v.toJSON(), rating: { average: rating.average, count: rating.count } };
  }

  async create(dto: CreateVehicleDto) {
    await this.assertRoom(dto.branchId);
    const v = await this.vehicles.create(dto).catch((e) => Promise.reject(this.duplicate(e)));
    this.announce(v);
    return v;
  }

  async update(id: string, dto: UpdateVehicleDto) {
    const { status, statusReason, ...fields } = dto;
    const v = await this.get(id);
    if (status && status !== v.status) {
      if (!canTransition(v.status, status)) throw badTransition(v.status, status);
      // Same atomic rule as the internal endpoint, so staff and Booking can't both win a race.
      await this.setStatus(id, status, statusReason);
    }
    const updated = await this.vehicles
      .findByIdAndUpdate(id, fields, { new: true, runValidators: true })
      .catch((e) => Promise.reject(this.duplicate(e)));
    if (!updated) throw notFound();
    return updated;
  }

  async remove(id: string) {
    const v = await this.vehicles.findOneAndDelete({ _id: id, status: { $nin: IN_USE } });
    if (!v) {
      await this.get(id); // 404 if it doesn't exist
      throw new ConflictException({ code: 'VEHICLE_IN_USE', message: 'A reserved or rented car cannot be deleted' });
    }
    return null;
  }

  async moveBranch(id: string, branchId: string) {
    const v = await this.get(id);
    if (v.branchId === branchId) return v;
    if (IN_USE.includes(v.status)) throw new ConflictException({ code: 'VEHICLE_IN_USE', message: 'A reserved or rented car cannot change branch' });
    await this.assertRoom(branchId);
    v.branchId = branchId;
    await v.save();
    this.announce(v);
    return v;
  }

  /**
   * The status contract (internal, used by Booking and Maintenance; also behind staff PATCH).
   * One atomic update: it only matches if the car is currently in a status allowed to become `to`,
   * so two bookings can never both reserve the same car.
   */
  async setStatus(id: string, to: VehicleStatus, reason?: string) {
    const v = await this.vehicles.findOneAndUpdate(
      { _id: id, status: { $in: statusesThatCanBecome(to) } },
      { status: to, statusReason: reason },
      { new: true },
    );
    if (!v) throw badTransition((await this.get(id)).status, to);
    this.announce(v);
    return v;
  }

  /** Internal contract: { id, make, model, category, branchId, dailyRate, status }. */
  async summary(id: string) {
    const v = await this.get(id);
    return { id: String(v._id), make: v.make, model: v.model, category: v.category, branchId: v.branchId, dailyRate: v.dailyRate, status: v.status };
  }

  /** Long poll: an available car of this category (and branch) now, or the first one freed within 25 s. */
  async waitForCar(q: WaitlistQuery) {
    const filter = { category: q.category, status: 'available' as const, ...(q.branchId && { branchId: q.branchId }) };
    const car = await this.waitlist.wait(
      (v) => v.status === 'available' && v.category === q.category && (!q.branchId || v.branchId === q.branchId),
      () => this.vehicles.findOne(filter).sort({ dailyRate: 1 }),
    );
    return car ? { available: true, vehicle: car } : { available: false };
  }

  /** A branch must exist and have a free place. */
  private async assertRoom(branchId: string) {
    const branch = await this.branches.get(branchId);
    const count = await this.vehicles.countDocuments({ branchId });
    if (count >= branch.capacity) {
      throw new ConflictException({ code: 'BRANCH_FULL', message: `${branch.name} is full (${branch.capacity} cars)` });
    }
  }

  /** Wakes the waitlist whenever a car is (or stays) available somewhere new. */
  private announce(v: VehicleDocument) {
    if (v.status === 'available') this.waitlist.notifyAvailable(v);
  }

  private duplicate(e: any) {
    return e?.code === 11000 ? new ConflictException({ code: 'PLATE_EXISTS', message: 'A car with this plate already exists' }) : e;
  }
}
