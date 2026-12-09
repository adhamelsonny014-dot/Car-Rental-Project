import { internalRequest } from '@app/common';
import { BadRequestException, HttpException, Injectable } from '@nestjs/common';

export interface BranchSummary { id: string; name: string; city: string; capacity: number }
export interface ReviewSummary { vehicleId: string; average: number; count: number }

/** My own Branches service: GET /internal/branches/:id -> { id, name, city, capacity }. */
@Injectable()
export class BranchesClient {
  private readonly base = process.env.BRANCHES_SERVICE_URL ?? 'http://localhost:3003';

  async get(id: string): Promise<BranchSummary> {
    try {
      return await internalRequest<BranchSummary>('GET', `${this.base}/internal/branches/${id}`);
    } catch (e) {
      if (e instanceof HttpException && e.getStatus() === 404) {
        throw new BadRequestException({ code: 'BRANCH_NOT_FOUND', message: 'Branch not found' });
      }
      throw e; // 503 if branches-service is down: better to refuse than to skip the capacity check
    }
  }
}

/**
 * Teammate call to Member 6 (Reviews): GET /internal/reviews/vehicles/:id/summary -> { vehicleId, average, count }.
 * Until Member 6's endpoint exists (or if it is down), this returns "no reviews yet" in the same shape,
 * so the car page still works and switches to real ratings by itself once Reviews is deployed.
 */
@Injectable()
export class ReviewsClient {
  private readonly base = process.env.REVIEWS_SERVICE_URL ?? 'http://localhost:3012';

  async summary(vehicleId: string): Promise<ReviewSummary> {
    try {
      return await internalRequest<ReviewSummary>('GET', `${this.base}/internal/reviews/vehicles/${vehicleId}/summary`, { timeoutMs: 2000 });
    } catch {
      return { vehicleId, average: 0, count: 0 };
    }
  }
}
