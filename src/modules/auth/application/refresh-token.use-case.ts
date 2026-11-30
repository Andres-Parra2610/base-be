import { Injectable } from '@nestjs/common';
import { ApplicationError } from '@/src/shared/application/errors';
import { FindUserByIdUseCase } from '@/src/modules/user';
import { TokenService } from './token.service';
import { AuthResult } from './login.use-case';

@Injectable()
export class RefreshTokenUseCase {
  constructor(
    private readonly tokenService: TokenService,
    private readonly findUserById: FindUserByIdUseCase,
  ) {}

  async execute(refreshToken: string): Promise<AuthResult> {
    try {
      const { id } = this.tokenService.verifyRefreshToken(refreshToken);
      const user = await this.findUserById.execute(id);
      const authUser = { id: user.id, email: user.email };

      return {
        token: this.tokenService.generateToken(authUser),
        refreshToken: this.tokenService.generateRefreshToken(authUser),
        user,
      };
    } catch {
      // Expired/forged token or deleted user: same answer, nothing to leak
      throw new ApplicationError('Invalid Refresh Token');
    }
  }
}
