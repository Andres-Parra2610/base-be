import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { FastifyRequest } from 'fastify';
import { ClsService } from 'nestjs-cls';
import { AUTH_USER_CONTEXT_KEY } from '@/src/shared/domain/auth-user';
import { IS_PUBLIC_KEY } from '@/src/shared/infrastructure/http/public.decorator';
import { TokenService } from '../../application/token.service';

/** Global guard (APP_GUARD): every route needs a valid token unless marked with @Public(). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly tokenService: TokenService,
    private readonly reflector: Reflector,
    private readonly cls: ClsService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const token = this.extractToken(context.switchToHttp().getRequest<FastifyRequest>());
    if (!token) throw new UnauthorizedException('Token not found');

    try {
      // Stored in the request context so any layer (e.g. audit columns) can read the current user
      this.cls.set(AUTH_USER_CONTEXT_KEY, this.tokenService.verifyToken(token));
    } catch {
      throw new UnauthorizedException('Invalid token');
    }
    return true;
  }

  private extractToken(request: FastifyRequest): string | undefined {
    // 1. Authorization header (mobile / API clients)
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    if (type === 'Bearer') return token;

    // 2. Cookie (web)
    return request.cookies?.access_token;
  }
}
