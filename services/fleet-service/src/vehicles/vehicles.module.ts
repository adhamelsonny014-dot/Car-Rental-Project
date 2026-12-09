import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { BranchesClient, ReviewsClient } from './clients';
import { Vehicle, VehicleSchema } from './vehicle.schema';
import { InternalVehiclesController, VehiclesController } from './vehicles.controller';
import { VehiclesService } from './vehicles.service';
import { WaitlistService } from './waitlist.service';

/** Module (NestJS building block): the vehicle schema, service, teammate clients, waitlist and controllers. */
@Module({
  imports: [MongooseModule.forFeature([{ name: Vehicle.name, schema: VehicleSchema }])],
  controllers: [VehiclesController, InternalVehiclesController],
  providers: [VehiclesService, WaitlistService, BranchesClient, ReviewsClient],
})
export class VehiclesModule {}
