import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { env } from '@/src/config/env';
import { UserModule } from '@/src/modules/user';
import { AuthController } from './infrastructure/http/auth.controller';
import { AuthGuard } from './infrastructure/http/auth.guard';
import { JwtTokenService } from './infrastructure/jwt-token.service';
import { TokenService } from './application/token.service';
import { LoginUseCase } from './application/login.use-case';
import { RefreshTokenUseCase } from './application/refresh-token.use-case';

@Module({
  imports: [
    UserModule,
    JwtModule.register({
      secret: env.JWT_SECRET,
      signOptions: { expiresIn: '7d' },
    }),
  ],
  controllers: [AuthController],
  providers: [
    { provide: TokenService, useClass: JwtTokenService },
    { provide: APP_GUARD, useClass: AuthGuard },
    LoginUseCase,
    RefreshTokenUseCase,
  ],
})
export class AuthModule {}
