import { Paginated } from '@app/common';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Branch } from './branch.schema';
import { CreateBranchDto, ListBranchesQuery, UpdateBranchDto } from './dto';

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Service (NestJS building block): all branch rules live here; controllers only translate HTTP. */
@Injectable()
export class BranchesService {
  constructor(@InjectModel(Branch.name) private readonly branches: Model<Branch>) {}

  async list(q: ListBranchesQuery) {
    const filter = q.city ? { city: new RegExp(`^${escapeRegex(q.city.trim())}$`, 'i') } : {};
    const [items, total] = await Promise.all([
      this.branches.find(filter).sort({ city: 1, name: 1 }).skip(q.skip).limit(q.limit),
      this.branches.countDocuments(filter),
    ]);
    return Paginated.of(items, total, q);
  }

  async get(id: string) {
    const branch = await this.branches.findById(id);
    if (!branch) throw new NotFoundException({ code: 'BRANCH_NOT_FOUND', message: 'Branch not found' });
    return branch;
  }

  async create(dto: CreateBranchDto) {
    try {
      return await this.branches.create(dto);
    } catch (e) {
      throw this.duplicate(e);
    }
  }

  async update(id: string, dto: UpdateBranchDto) {
    try {
      const branch = await this.branches.findByIdAndUpdate(id, dto, { new: true, runValidators: true });
      if (!branch) throw new NotFoundException({ code: 'BRANCH_NOT_FOUND', message: 'Branch not found' });
      return branch;
    } catch (e) {
      throw this.duplicate(e);
    }
  }

  /** The contract other services use: GET /internal/branches/:id -> { id, name, city, capacity }. */
  async summary(id: string) {
    const b = await this.get(id);
    return { id: String(b._id), name: b.name, city: b.city, capacity: b.capacity };
  }

  private duplicate(e: any) {
    return e?.code === 11000 ? new ConflictException({ code: 'BRANCH_EXISTS', message: 'A branch with this name already exists' }) : e;
  }
}
