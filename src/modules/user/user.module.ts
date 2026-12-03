import { Module } from '@nestjs/common';
import { UserController } from './infrastructure/http/user.controller';
import { UserRepository } from './domain/repositories/user.repository';
import { TypeOrmUserRepository } from './infrastructure/persistence/repositories/typeorm-user.repository';
import { CreateUserUseCase } from './application/create-user.use-case';
import { UpdateUserUseCase } from './application/update-user.use-case';
import { DeleteUserUseCase } from './application/delete-user.use-case';
import { FindUserByIdUseCase } from './application/find-user-by-id.use-case';
import { FindUserByEmailUseCase } from './application/find-user-by-email.use-case';
import { FindUsersUseCase } from './application/find-users.use-case';

@Module({
  controllers: [UserController],
  providers: [
    // Repositories are private to this module: never exported.
    // Where users are stored is decided here. For Firestore: useClass: FirestoreUserRepository
    { provide: UserRepository, useClass: TypeOrmUserRepository },
    CreateUserUseCase,
    UpdateUserUseCase,
    DeleteUserUseCase,
    FindUserByIdUseCase,
    FindUserByEmailUseCase,
    FindUsersUseCase,
  ],
  // Public API: only the use cases other modules need (see index.ts)
  exports: [FindUserByIdUseCase, FindUserByEmailUseCase],
})
export class UserModule {}
