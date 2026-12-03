import { Injectable } from '@nestjs/common';
import { Repository } from 'typeorm';
import { Page, PageQuery } from '@/src/shared/domain/pagination';
import { DbTransactionContext } from '@/src/shared/infrastructure/transactions/transaction-context';
import {
  QueryableFields,
  TypeOrmQueryHelper,
} from '@/src/shared/infrastructure/database/typeorm-query.helper';
import { UserModel } from '../../../domain/user.model';
import { FindUserOptions, UserRepository } from '../../../domain/repositories/user.repository';
import { UserEntity } from '../user.entity';

// What the client may filter, sort and search by (never the password)
const QUERYABLE_FIELDS: QueryableFields = {
  filterable: ['fullName', 'email', 'createdAt'],
  sortable: ['fullName', 'email', 'createdAt'],
  searchable: ['fullName', 'email'],
};

@Injectable()
export class TypeOrmUserRepository implements UserRepository {
  constructor(private readonly transactionContext: DbTransactionContext) {}

  // Resolved per call so queries join the active @Transactional transaction, if any
  private get repository(): Repository<UserEntity> {
    return this.transactionContext.getEntityManager().getRepository(UserEntity);
  }

  async create(user: UserModel): Promise<UserModel> {
    // insert, not save: save is an upsert and would overwrite an existing id
    const entity = this.toEntity(user);
    await this.repository.insert(entity);
    return this.toDomain(entity);
  }

  async update(user: UserModel): Promise<UserModel> {
    // deletedAt is left out so a user deleted meanwhile is not brought back
    return this.toDomain(await this.repository.save(this.toEntity(user, { deletedAt: undefined })));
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
    const page = await TypeOrmQueryHelper.findPage(
      this.repository.createQueryBuilder('user'),
      query,
      QUERYABLE_FIELDS,
    );
    return { ...page, data: page.data.map((entity) => this.toDomain(entity)) };
  }

  private toDomain(entity: UserEntity, options?: FindUserOptions): UserModel {
    return new UserModel({
      ...entity,
      // The hash never leaves the repository unless explicitly asked for (login)
      password: options?.withPassword ? entity.password : undefined,
    });
  }

  private toEntity(user: UserModel, overrides: Partial<UserEntity> = {}): UserEntity {
    return Object.assign(new UserEntity(), user, overrides);
  }
}
