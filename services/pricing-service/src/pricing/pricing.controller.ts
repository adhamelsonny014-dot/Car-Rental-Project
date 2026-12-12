import { Role } from '@app/common';
import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { ParseObjectIdPipe } from '../common/parse-object-id.pipe';
import { Roles, RolesGuard } from '../common/roles.guard';
import { CreateCouponDto, CreateSeasonDto, InternalQuoteDto, PublicQuoteQuery, UpdateCouponDto, UpdateSeasonDto } from './dto';
import { PricingService } from './pricing.service';

// Public and admin pricing endpoints exposed through /api/pricing.
@ApiTags('pricing')
@ApiSecurity('internal')
@UseGuards(RolesGuard)
@Controller('pricing')
export class PricingController {
  constructor(private readonly pricing: PricingService) {}

  @Get('quote')
  @ApiOperation({ summary: 'Compute live rental quote for a vehicle (public)' })
  quote(@Query() q: PublicQuoteQuery) {
    return this.pricing.quoteForVehicle(q.vehicleId, q.from, q.to, q.coupon);
  }

  @Get('promos')
  @ApiOperation({ summary: 'List active seasons, coupons, and weekend multiplier (public)' })
  promos() {
    return this.pricing.getPromos();
  }

  @Get('seasons')
  @Roles(Role.ADMIN)
  @ApiSecurity('user-id')
  @ApiSecurity('user-role')
  @ApiOperation({ summary: 'List all seasons (admin)' })
  listSeasons() {
    return this.pricing.listSeasons();
  }

  @Post('seasons')
  @Roles(Role.ADMIN)
  @ApiSecurity('user-id')
  @ApiSecurity('user-role')
  @ApiOperation({ summary: 'Create a seasonal multiplier (admin)' })
  createSeason(@Body() dto: CreateSeasonDto) {
    return this.pricing.createSeason(dto);
  }

  @Patch('seasons/:id')
  @Roles(Role.ADMIN)
  @ApiSecurity('user-id')
  @ApiSecurity('user-role')
  @ApiOperation({ summary: 'Update a seasonal multiplier (admin)' })
  updateSeason(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdateSeasonDto) {
    return this.pricing.updateSeason(id, dto);
  }

  @Get('coupons')
  @Roles(Role.ADMIN)
  @ApiSecurity('user-id')
  @ApiSecurity('user-role')
  @ApiOperation({ summary: 'List all coupons (admin)' })
  listCoupons() {
    return this.pricing.listCoupons();
  }

  @Post('coupons')
  @Roles(Role.ADMIN)
  @ApiSecurity('user-id')
  @ApiSecurity('user-role')
  @ApiOperation({ summary: 'Create a promo coupon (admin)' })
  createCoupon(@Body() dto: CreateCouponDto) {
    return this.pricing.createCoupon(dto);
  }

  @Patch('coupons/:id')
  @Roles(Role.ADMIN)
  @ApiSecurity('user-id')
  @ApiSecurity('user-role')
  @ApiOperation({ summary: 'Update a promo coupon (admin)' })
  updateCoupon(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdateCouponDto) {
    return this.pricing.updateCoupon(id, dto);
  }
}

// Service-to-service endpoints under /internal/pricing (blocked from external gateway access).
@ApiTags('internal')
@ApiSecurity('internal')
@Controller('internal/pricing')
export class InternalPricingController {
  constructor(private readonly pricing: PricingService) {}

  @Post('quote')
  @ApiOperation({ summary: 'Compute quote from dailyRate and dates for booking-service' })
  quote(@Body() dto: InternalQuoteDto) {
    return this.pricing.calculateQuote(dto);
  }

  @Post('coupons/:code/redeem')
  @ApiOperation({ summary: 'Increment coupon usage when a booking is created' })
  redeem(@Param('code') code: string) {
    return this.pricing.redeemCoupon(code);
  }
}
