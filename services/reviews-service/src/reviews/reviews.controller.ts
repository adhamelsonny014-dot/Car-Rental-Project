import { CurrentUser, Role } from '@app/common';
import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { ParseLimitPipe } from '../common/parse-limit.pipe';
import { Roles, RolesGuard } from '../common/roles.guard';
import { CreateReviewDto, ReviewListQuery } from './dto';
import { ReviewsService } from './reviews.service';

/**
 * Controller (NestJS building block). Through the gateway: /api/reviews/...
 * GETs of cars/branches/top are public (Next.js builds the review pages from them); writes check the role (RolesGuard).
 * Pipes: ParseObjectIdPipe turns a bad :id into 400; my own ParseLimitPipe checks ?limit= and ?minReviews=.
 */
@ApiTags('reviews')
@ApiSecurity('internal')
@UseGuards(RolesGuard)
@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Post()
  @Roles(Role.CUSTOMER)
  @ApiSecurity('user-id') @ApiSecurity('user-role')
  @ApiOperation({ summary: 'Review a finished trip (customer; only the booking owner, only when completed, once per booking)' })
  create(@CurrentUser('userId') userId: string, @Body() dto: CreateReviewDto) {
    return this.reviews.create(userId, dto);
  }

  // Fixed words (top, mine) are declared before the :id routes so they are never read as ids.
  @Get('top')
  @ApiOperation({ summary: 'Best-rated cars and branches right now (public): ?limit=5&minReviews=1' })
  top(@Query('limit', new ParseLimitPipe(5, 20)) limit: number, @Query('minReviews', new ParseLimitPipe(1, 1000)) minReviews: number) {
    return this.reviews.top(limit, minReviews);
  }

  @Get('mine')
  @Roles(Role.CUSTOMER)
  @ApiSecurity('user-id') @ApiSecurity('user-role')
  @ApiOperation({ summary: 'My own reviews (customer), newest first' })
  mine(@CurrentUser('userId') userId: string, @Query() q: ReviewListQuery) {
    return this.reviews.mine(userId, q);
  }

  @Get('vehicles/:vehicleId')
  @ApiOperation({ summary: "A car's reviews with its average rating (public)" })
  forVehicle(@Param('vehicleId', ParseObjectIdPipe) vehicleId: string, @Query() q: ReviewListQuery) {
    return this.reviews.forVehicle(vehicleId, q);
  }

  @Get('branches/:branchId')
  @ApiOperation({ summary: "A branch's reviews with its average rating (public)" })
  forBranch(@Param('branchId', ParseObjectIdPipe) branchId: string, @Query() q: ReviewListQuery) {
    return this.reviews.forBranch(branchId, q);
  }

  @Delete(':id')
  @HttpCode(200)
  @Roles(Role.ADMIN)
  @ApiSecurity('user-id') @ApiSecurity('user-role')
  @ApiOperation({ summary: 'Moderation: delete a review (admin)' })
  remove(@Param('id', ParseObjectIdPipe) id: string) {
    return this.reviews.remove(id);
  }
}

/** Service-to-service only (the gateway never forwards /internal). Used by Fleet (Member 1) for the rating on the car page. */
@ApiTags('internal')
@ApiSecurity('internal')
@Controller('internal/reviews')
export class InternalReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Get('vehicles/:vehicleId/summary')
  @ApiOperation({ summary: '{ vehicleId, average, count } (count 0 and average 0 when there are no reviews)' })
  summary(@Param('vehicleId', ParseObjectIdPipe) vehicleId: string) {
    return this.reviews.summary(vehicleId);
  }
}
