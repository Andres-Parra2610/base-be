import '@fastify/cookie';
import { Body, Controller, Post, Headers as HeadersDec, Res, Req } from '@nestjs/common';
import { LoginDto } from './dto/login.dto';
import { LoginUseCase } from '../../application/login.use-case';
import { FastifyReply, FastifyRequest } from 'fastify';
import { env } from '@/src/config/env';

import { RefreshTokenUseCase } from '../../application/refresh-token.use-case';
import { Public } from '@/src/shared/infrastructure/http/public.decorator';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly loginUseCase: LoginUseCase,
    private readonly refreshTokenUseCase: RefreshTokenUseCase,
  ) {}

  @Public()
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @HeadersDec('x-device') device: string,
    @Res({ passthrough: true }) res: FastifyReply,
  ) {
    const result = await this.loginUseCase.execute(dto);

    if (device === 'web') {
      res.setCookie('access_token', result.token, {
        httpOnly: true,
        path: '/',
        signed: true,
        secure: env.NODE_ENV === 'production',
      });
      res.setCookie('refresh_token', result.refreshToken, {
        httpOnly: true,
        path: '/',
        signed: true,
        secure: env.NODE_ENV === 'production',
      });
      return { user: result.user };
    }

    return result;
  }

  @Public()
  @Post('refresh')
  async refresh(
    @HeadersDec('x-device') device: string,
    @Res({ passthrough: true }) res: FastifyReply,
    @Body() body: { refreshToken: string },
    @Req() req: FastifyRequest,
  ) {
    let refreshToken: string | undefined = body?.refreshToken;

    if (device === 'web') {
      refreshToken = req.cookies['refresh_token'];
    }

    if (!refreshToken) {
      throw new Error('No refresh token provided');
    }

    const result = await this.refreshTokenUseCase.execute(refreshToken);

    if (device === 'web') {
      res.setCookie('access_token', result.token, {
        httpOnly: true,
        path: '/',
        signed: true,
        secure: env.NODE_ENV === 'production',
      });
      res.setCookie('refresh_token', result.refreshToken, {
        httpOnly: true,
        path: '/',
        signed: true,
        secure: env.NODE_ENV === 'production',
      });
      return { user: result.user };
    }

    return result;
  }
}
