import { Injectable } from '@nestjs/common';
import { ApplicationError } from '@/src/shared/application/errors';
import { comparePassword } from '@/src/shared/utils/hash-password';
import { FindUserByEmailUseCase, UserModel } from '@/src/modules/user';
import { TokenService } from './token.service';

export interface LoginInput {
  email: string;
  password: string;
}

// What the API returns about the user: data only, never the password hash
export type PublicUser = Omit<UserModel, 'password' | 'cloneWith' | 'toObject'>;

export interface AuthResult {
  token: string;
  refreshToken: string;
  user: PublicUser;
}

@Injectable()
export class LoginUseCase {
  constructor(
    private readonly tokenService: TokenService,
    private readonly findUserByEmail: FindUserByEmailUseCase,
  ) {}

  async execute(input: LoginInput): Promise<AuthResult> {
    const user = await this.findUserByEmail.execute(input.email, { withPassword: true });
    const isPasswordValid =
      user?.password && (await comparePassword(input.password, user.password));
    if (!user || !isPasswordValid) {
      throw new ApplicationError('Usuario o contraseña incorrecta');
    }

    const { password: _passwordHash, ...publicUser } = user;
    const authUser = { id: user.id, email: user.email };
    return {
      token: this.tokenService.generateToken(authUser),
      refreshToken: this.tokenService.generateRefreshToken(authUser),
      user: publicUser,
    };
  }
}
