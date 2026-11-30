import { Injectable } from '@nestjs/common';
import { hashPassword } from '@/src/shared/utils/hash-password';
import { UserModel } from '../domain/user.model';
import { UserRepository } from '../domain/repositories/user.repository';
import { CreateUserInput } from './create-user.use-case';
import { FindUserByIdUseCase } from './find-user-by-id.use-case';

export type UpdateUserInput = Partial<CreateUserInput>;

@Injectable()
export class UpdateUserUseCase {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly findUserById: FindUserByIdUseCase,
  ) {}

  async execute(id: string, input: UpdateUserInput): Promise<UserModel> {
    const user = await this.findUserById.execute(id);
    const { password, ...changes } = input;

    if (password !== undefined) {
      UserModel.validatePassword(password);
    }

    const updatedUser = user.cloneWith({
      ...changes,
      ...(password !== undefined && { password: hashPassword(password) }),
    });

    return this.userRepository.update(updatedUser);
  }
}
