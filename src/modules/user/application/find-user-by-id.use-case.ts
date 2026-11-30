import { Injectable } from '@nestjs/common';
import { NotFoundError } from '@/src/shared/application/errors';
import { UserModel } from '../domain/user.model';
import { UserRepository } from '../domain/repositories/user.repository';

@Injectable()
export class FindUserByIdUseCase {
  constructor(private readonly userRepository: UserRepository) {}

  async execute(id: string): Promise<UserModel> {
    const user = await this.userRepository.findById(id);
    if (!user) throw new NotFoundError('Usuario no encontrado');
    return user;
  }
}
