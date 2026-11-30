import { Injectable } from '@nestjs/common';
import { Repository } from 'typeorm';
import { Page, PageQuery } from '@/src/shared/domain/pagination';
import { DbTransactionContext } from '@/src/shared/infrastructure/transactions/transaction-context';
import { TypeOrmQueryHelper } from '@/src/shared/infrastructure/database/typeorm-query.helper';
import { UserModel } from '../../../domain/user.model';
import { FindUserOptions, UserRepository } from '../../../domain/repositories/user.repository';
import { UserEntity } from '../user.entity';

const ALLOWED_FILTERS = ['fullName', 'email'];
const ALLOWED_SORT = ['createdAt', 'fullName'];

@Injectable()
export class TypeOrmUserRepository implements UserRepository {
  constructor(private readonly transactionContext: DbTransactionContext) {}

  // Resolved per call so queries join the active @Transactional transaction, if any
  private get repository(): Repository<UserEntity> {
    return this.transactionContext.getEntityManager().getRepository(UserEntity);
  }

  async create(user: UserModel): Promise<UserModel> {
    return this.toDomain(await this.repository.save(this.toEntity(user)));
  }

  async update(user: UserModel): Promise<UserModel> {
    return this.toDomain(await this.repository.save(this.toEntity(user)));
  }

  async delete(id: string): Promise<void> {
    await this.repository.softDelete(id);
  }

  async findById(id: string): Promise<UserModel | null> {
    const entity = await this.repository.findOne({ where: { id } });
    return entity && this.toDomain(entity);
  }

  async findByEmail(email: string, options?: FindUserOptions): Promise<UserModel | null> {
    const entity = await this.repository.findOne({ where: { email } });
    return entity && this.toDomain(entity, options);
  }

  async findAll(query: PageQuery): Promise<Page<UserModel>> {
    const queryBuilder = TypeOrmQueryHelper.applyRequest(
      this.repository.createQueryBuilder('user'),
      query,
      ALLOWED_FILTERS,
      ALLOWED_SORT,
    );
    const [entities, total] = await queryBuilder.getManyAndCount();
    return {
      data: entities.map((entity) => this.toDomain(entity)),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  private toDomain(entity: UserEntity, options?: FindUserOptions): UserModel {
    return new UserModel({
      ...entity,
      // The hash never leaves the repository unless explicitly asked for (login)
      password: options?.withPassword ? entity.password : undefined,
    });
  }

  private toEntity(user: UserModel): UserEntity {
    return Object.assign(new UserEntity(), user);
  }
}
