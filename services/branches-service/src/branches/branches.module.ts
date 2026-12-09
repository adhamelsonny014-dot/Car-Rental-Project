import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Branch, BranchSchema } from './branch.schema';
import { BranchesController, InternalBranchesController } from './branches.controller';
import { BranchesService } from './branches.service';

/** Module (NestJS building block): groups the branch schema, service and controllers. */
@Module({
  imports: [MongooseModule.forFeature([{ name: Branch.name, schema: BranchSchema }])],
  controllers: [BranchesController, InternalBranchesController],
  providers: [BranchesService],
})
export class BranchesModule {}
