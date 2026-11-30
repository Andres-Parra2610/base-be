import { AuthUser } from '@/src/shared/domain/auth-user';

// Port: an abstract class (not an interface) so it doubles as the Nest DI token
export abstract class TokenService {
  abstract generateToken(user: AuthUser): string;
  abstract generateRefreshToken(user: AuthUser): string;
  abstract verifyToken(token: string): AuthUser;
  abstract verifyRefreshToken(token: string): AuthUser;
}
