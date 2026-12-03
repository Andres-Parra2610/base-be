import { Injectable } from '@nestjs/common';
import { UserModel } from '../domain/user.model';
import { FindUserOptions, UserRepository } from '../domain/repositories/user.repository';

@Injectable()
export class FindUserByEmailUseCase {
  constructor(private readonly userRepository: UserRepository) {}

  execute(email: string, options?: FindUserOptions): Promise<UserModel | null> {
    return this.userRepository.findByEmail(UserModel.normalizeEmail(email), options);
  }
}
