import { Role } from '@app/common';
import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Roles, RolesGuard } from '../common/roles.guard';
import { BranchesService } from './branches.service';
import { CreateBranchDto, ListBranchesQuery, UpdateBranchDto } from './dto';

/**
 * Controller (NestJS building block). Through the gateway: /api/branches/...
 * GETs are public (Next.js builds pages from them); writes are staff/admin only.
 * Pipe (building block): ParseObjectIdPipe turns a bad :id into 400 instead of a database error.
 */
@ApiTags('branches')
@ApiSecurity('internal')
@UseGuards(RolesGuard)
@Controller('branches')
export class BranchesController {
  constructor(private readonly branches: BranchesService) {}

  @Get()
  @ApiOperation({ summary: 'List branches (public): ?city=&page=&limit=' })
  list(@Query() q: ListBranchesQuery) {
    return this.branches.list(q);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One branch (public)' })
  get(@Param('id', ParseObjectIdPipe) id: string) {
    return this.branches.get(id);
  }

  @Post()
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiSecurity('user-id') @ApiSecurity('user-role')
  @ApiOperation({ summary: 'Create a branch (staff/admin)' })
  create(@Body() dto: CreateBranchDto) {
    return this.branches.create(dto);
  }

  @Patch(':id')
  @Roles(Role.STAFF, Role.ADMIN)
  @ApiSecurity('user-id') @ApiSecurity('user-role')
  @ApiOperation({ summary: 'Edit a branch (staff/admin)' })
  update(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdateBranchDto) {
    return this.branches.update(id, dto);
  }
}

/** Service-to-service only (the gateway never forwards /internal). Used by fleet-service for the capacity check. */
@ApiTags('internal')
@ApiSecurity('internal')
@Controller('internal/branches')
export class InternalBranchesController {
  constructor(private readonly branches: BranchesService) {}

  @Get(':id')
  @ApiOperation({ summary: '{ id, name, city, capacity }' })
  get(@Param('id', ParseObjectIdPipe) id: string) {
    return this.branches.summary(id);
  }
}
