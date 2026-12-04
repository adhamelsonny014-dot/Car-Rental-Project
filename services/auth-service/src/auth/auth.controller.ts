import { CurrentUser, CurrentUserData, Role } from '@app/common';
import {
  Body, CanActivate, Controller, ExecutionContext, ForbiddenException, Get, HttpCode, Injectable, Param, Patch, Post,
  Query, UseGuards,
} from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { ChangePasswordDto, ListUsersQuery, LoginDto, RefreshDto, SetRoleDto, SetStatusDto, SignupDto } from './dto';

/** Second line of defence behind the gateway's role rules. */
@Injectable()
class AdminOnly implements CanActivate {
  canActivate(ctx: ExecutionContext) {
    if (ctx.switchToHttp().getRequest().headers['x-user-role'] !== Role.ADMIN) throw new ForbiddenException('Admins only');
    return true;
  }
}

/** Through the gateway: /api/auth/... (signup, login, refresh, logout are public there). */
@ApiTags('auth')
@ApiSecurity('internal')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('signup')
  @ApiOperation({ summary: 'Create a customer account; returns tokens + user' })
  signup(@Body() dto: SignupDto) {
    return this.auth.signup(dto);
  }

  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({ summary: 'New access + refresh token; the old refresh token stops working' })
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @Post('logout')
  @HttpCode(200)
  logout(@Body() dto: RefreshDto) {
    return this.auth.logout(dto.refreshToken);
  }

  @Get('me')
  @ApiSecurity('user-id')
  me(@CurrentUser('userId') userId: string) {
    return this.auth.me(userId);
  }

  @Post('change-password')
  @HttpCode(200)
  @ApiSecurity('user-id')
  changePassword(@CurrentUser('userId') userId: string, @Body() dto: ChangePasswordDto) {
    return this.auth.changePassword(userId, dto);
  }
}

/** Through the gateway: /api/users/... (admin only). */
@ApiTags('users (admin)')
@ApiSecurity('internal') @ApiSecurity('user-id') @ApiSecurity('user-role')
@UseGuards(AdminOnly)
@Controller('users')
export class UsersController {
  constructor(private readonly auth: AuthService) {}

  @Get()
  @ApiOperation({ summary: 'List users: ?search=&role=&status=&page=&limit=' })
  list(@Query() q: ListUsersQuery) {
    return this.auth.listUsers(q);
  }

  @Patch(':id/role')
  setRole(@CurrentUser() admin: CurrentUserData, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: SetRoleDto) {
    return this.auth.setRole(admin, id, dto.role);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Disable or re-activate; disabling logs the user out everywhere' })
  setStatus(@CurrentUser() admin: CurrentUserData, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: SetStatusDto) {
    return this.auth.setStatus(admin, id, dto.status);
  }
}

/** Service-to-service only (the gateway never forwards /internal). E.g. Reviews checks a user exists. */
@ApiTags('internal')
@ApiSecurity('internal')
@Controller('internal/users')
export class InternalUsersController {
  constructor(private readonly auth: AuthService) {}

  @Get(':id')
  get(@Param('id', ParseObjectIdPipe) id: string) {
    return this.auth.findUser(id);
  }
}
