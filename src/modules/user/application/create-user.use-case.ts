import { Injectable } from '@nestjs/common';
import { generateUuidV4 } from '@/src/shared/utils/generate-uuid';
import { hashPassword } from '@/src/shared/utils/hash-password';
import { UserModel } from '../domain/user.model';
import { UserRepository } from '../domain/repositories/user.repository';

export interface CreateUserInput {
  fullName: string;
  email: string;
  password: string;
}

@Injectable()
export class CreateUserUseCase {
  constructor(private readonly userRepository: UserRepository) {}

  async execute(input: CreateUserInput): Promise<UserModel> {
    UserModel.validatePassword(input.password);

    const user = new UserModel({
      id: generateUuidV4(),
      fullName: input.fullName,
      email: input.email,
      password: hashPassword(input.password),
    });

    return this.userRepository.create(user);
  }
}
