import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { env } from '@/src/config/env';
import { NODE_ENV } from '@/src/config/node-env';
import { AuthUser } from '@/src/shared/domain/auth-user';
import { TokenService } from '../application/token.service';

@Injectable()
export class JwtTokenService implements TokenService {
  constructor(private readonly jwtService: JwtService) {}

  generateToken(user: AuthUser): string {
    return this.jwtService.sign(user, {
      expiresIn: env.NODE_ENV === NODE_ENV.DEVELOPMENT ? '7d' : '15m',
      secret: env.JWT_SECRET,
    });
  }

  generateRefreshToken(user: AuthUser): string {
    return this.jwtService.sign(user, { secret: env.JWT_REFRESH_TOKEN });
  }

  verifyToken(token: string): AuthUser {
    return this.jwtService.verify<AuthUser>(token);
  }

  verifyRefreshToken(token: string): AuthUser {
    return this.jwtService.verify<AuthUser>(token, { secret: env.JWT_REFRESH_TOKEN });
  }
}
