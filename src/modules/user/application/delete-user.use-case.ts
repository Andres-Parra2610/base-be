import { Injectable } from '@nestjs/common';
import { UserRepository } from '../domain/repositories/user.repository';
import { FindUserByIdUseCase } from './find-user-by-id.use-case';

@Injectable()
export class DeleteUserUseCase {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly findUserById: FindUserByIdUseCase,
  ) {}

  async execute(id: string): Promise<{ id: string; message: string }> {
    await this.findUserById.execute(id); // throws NotFoundError
    await this.userRepository.delete(id);
    return { id, message: 'Usuario eliminado correctamente' };
  }
}
