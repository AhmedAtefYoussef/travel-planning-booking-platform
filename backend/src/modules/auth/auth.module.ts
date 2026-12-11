import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { UsersModule } from '../users';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PasswordResetService } from './password-reset.service';
import {
  PasswordReset,
  PasswordResetSchema,
} from './schemas/password-reset.schema';

/** /api/auth/*: registration, login, lockout, sessions and cookies (ACC-01..ACC-08, ACC-19), and the ACC-07 password reset. */
@Module({
  imports: [
    UsersModule,
    MongooseModule.forFeature([
      { name: PasswordReset.name, schema: PasswordResetSchema },
    ]),
  ],
  controllers: [AuthController],
  providers: [AuthService, PasswordResetService],
})
export class AuthModule {}
