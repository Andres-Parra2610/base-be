import { Injectable } from '@nestjs/common';
import { Page, PageQuery } from '@/src/shared/domain/pagination';
import { UserModel } from '../domain/user.model';
import { UserRepository } from '../domain/repositories/user.repository';

@Injectable()
export class FindUsersUseCase {
  constructor(private readonly userRepository: UserRepository) {}

  execute(query: PageQuery): Promise<Page<UserModel>> {
    return this.userRepository.findAll(query);
  }
}
