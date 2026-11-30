import { Injectable } from '@nestjs/common';
import { Repository } from 'typeorm';
import { UserEntity } from '../entities/user.entity';
import {
  IFindUserByEmailOptions,
  IUserRepository,
} from '../../../domain/ports/user-repository.port';
import { UserModel } from '../../../domain/models/user.model';
import { UserMapper } from '../mappers/user.mapper';
import { HandleDbErrors } from '@/src/core/decorators/errors/db-errors.decortator';
import { TypeOrmQueryHelper } from '@/src/shared/infrastructure/persistent/typeorm/filter/typeorm-query-filter';
import { QueryDto } from '@/src/utils/dto/pagination.dto';
import { PaginationResponse } from '@/src/shared/infrastructure/types/pagination.type';
import { DbTransactionContext } from '@/src/shared/infrastructure/transactional/typeorm/transaction-context';

@Injectable()
export class UserRepository implements IUserRepository {
  constructor(private readonly transactionContext: DbTransactionContext) {}

  // Resolved per call so queries join the active @Transactional transaction, if any
  private get repository(): Repository<UserEntity> {
    return this.transactionContext.getEntityManager().getRepository(UserEntity);
  }

  @HandleDbErrors()
  async create(user: UserModel): Promise<UserModel> {
    const persistenceModel = UserMapper.toPersistence(user);
    const savedEntity = await this.repository.save(persistenceModel);
    return UserMapper.toDomain(savedEntity);
  }

  @HandleDbErrors()
  async findAll(queryDto: QueryDto): Promise<PaginationResponse<UserModel>> {
    const qb = this.repository.createQueryBuilder('user');

    const allowedFilters = ['fullName', 'email'];
    const allowedSort = ['createdAt', 'fullName'];

    const queryBuilder = TypeOrmQueryHelper.applyRequest(qb, queryDto, allowedFilters, allowedSort);

    const [entities, total] = await queryBuilder.getManyAndCount();
    return {
      data: entities.map((entity) => UserMapper.toDomain(entity)),
      total,
      page: queryDto.page,
      limit: queryDto.limit,
    };
  }

  @HandleDbErrors()
  async findByEmail(email: string, options?: IFindUserByEmailOptions): Promise<UserModel | null> {
    const entity = await this.repository.findOne({ where: { email } });
    if (!entity) return null;
    return UserMapper.toDomain(entity, options);
  }

  @HandleDbErrors()
  async findById(id: string): Promise<UserModel | null> {
    const entity = await this.repository.findOne({ where: { id } });
    if (!entity) return null;
    return UserMapper.toDomain(entity);
  }

  @HandleDbErrors()
  async update(user: UserModel): Promise<UserModel> {
    const persistenceModel = UserMapper.toPersistence(user);
    const updatedEntity = await this.repository.save(persistenceModel);
    return UserMapper.toDomain(updatedEntity);
  }

  @HandleDbErrors()
  async delete(id: string, hard: boolean = false): Promise<void> {
    if (hard) {
      await this.repository.delete(id);
    } else {
      await this.repository.update(id, { deletedAt: new Date() });
    }
  }
}
