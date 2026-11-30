import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable } from 'rxjs';
import { ClsService } from 'nestjs-cls';
import { FastifyRequest } from 'fastify';
import { TokenPayload } from '@/src/modules/auth/application/interfaces/token-paylaod';

@Injectable()
export class RequestInterceptor implements NestInterceptor {
  constructor(private readonly cls: ClsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<FastifyRequest & { user?: TokenPayload }>();

    if (request.user) {
      this.cls.set('user', request.user);
    }

    return next.handle();
  }
}
