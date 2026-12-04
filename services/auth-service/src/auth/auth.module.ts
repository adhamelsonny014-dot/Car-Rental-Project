import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthController, InternalUsersController, UsersController } from './auth.controller';
import { AuthService } from './auth.service';
import { RefreshToken, RefreshTokenSchema, User, UserSchema } from './schemas';

@Module({
  imports: [MongooseModule.forFeature([{ name: User.name, schema: UserSchema }, { name: RefreshToken.name, schema: RefreshTokenSchema }])],
  controllers: [AuthController, UsersController, InternalUsersController],
  providers: [AuthService],
})
export class AuthModule {}
