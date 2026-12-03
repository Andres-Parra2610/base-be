import { Test, TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { DatabaseModule } from '@/src/shared/infrastructure/database/database.module';
import { TransactionsModule } from '@/src/shared/infrastructure/transactions/transactions.module';
import { UserRepository } from '@/src/modules/user/domain/repositories/user.repository';
import { TypeOrmUserRepository } from '@/src/modules/user/infrastructure/persistence/repositories/typeorm-user.repository';
import { TestIntegrationUtils } from '../../utils/test-integration.utils';
import { describeUserRepositoryContract } from './user-repository.contract';

let moduleRef: TestingModule;
let dataSource: DataSource;

beforeAll(async () => {
  moduleRef = await Test.createTestingModule({
    imports: [DatabaseModule, TransactionsModule],
    providers: [{ provide: UserRepository, useClass: TypeOrmUserRepository }],
  }).compile();
  dataSource = moduleRef.get<DataSource>('DATA_SOURCE');
});

afterAll(async () => {
  await dataSource.destroy();
  await moduleRef.close();
});

describeUserRepositoryContract('TypeORM (Postgres)', () => ({
  repository: moduleRef.get(UserRepository),
  clear: () => TestIntegrationUtils.clearDatabase(dataSource),
}));
