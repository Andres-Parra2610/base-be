import { Injectable } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { Transactional } from '@/src/shared/application/transactional.decorator';
import { DatabaseModule } from '@/src/shared/infrastructure/database/database.module';
import { TransactionsModule } from '@/src/shared/infrastructure/transactions/transactions.module';
import { UserRepository } from '@/src/modules/user/domain/repositories/user.repository';
import { TypeOrmUserRepository } from '@/src/modules/user/infrastructure/persistence/repositories/typeorm-user.repository';
import { UserModel } from '@/src/modules/user/domain/user.model';
import { generateUuidV4 } from '@/src/shared/utils/generate-uuid';
import { TestIntegrationUtils } from '../../utils/test-integration.utils';

const buildUser = (fullName: string) =>
  new UserModel({
    id: generateUuidV4(),
    fullName,
    email: `${generateUuidV4()}@test.com`,
    password: 'hashed-password',
  });

// Plays the role of a use case doing several writes
@Injectable()
class UserWritesService {
  constructor(private readonly userRepository: UserRepository) {}

  @Transactional()
  async createAndFail(user: UserModel) {
    await this.userRepository.create(user);
    throw new Error('fails after writing');
  }

  @Transactional()
  async create(user: UserModel) {
    return this.userRepository.create(user);
  }

  @Transactional({ propagation: 'REQUIRES_NEW' })
  async createIndependently(user: UserModel) {
    return this.userRepository.create(user);
  }

  @Transactional()
  async createBothThenFail(
    outerUser: UserModel,
    innerUser: UserModel,
    innerIsIndependent: boolean,
  ) {
    await this.userRepository.create(outerUser);
    // Goes through the instance so the inner call is also wrapped
    await (innerIsIndependent ? this.createIndependently(innerUser) : this.create(innerUser));
    throw new Error('outer fails after both writes');
  }
}

describe('@Transactional (integration)', () => {
  let moduleRef: TestingModule;
  let dataSource: DataSource;
  let service: UserWritesService;
  let userRepository: UserRepository;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [DatabaseModule, TransactionsModule],
      // The repository is private to UserModule, so the test wires it directly
      providers: [UserWritesService, { provide: UserRepository, useClass: TypeOrmUserRepository }],
    }).compile();
    await moduleRef.init(); // wraps @Transactional methods

    dataSource = moduleRef.get<DataSource>('DATA_SOURCE');
    service = moduleRef.get(UserWritesService);
    userRepository = moduleRef.get(UserRepository);
  });

  beforeEach(() => TestIntegrationUtils.clearDatabase(dataSource));

  afterAll(async () => {
    await dataSource.destroy();
    await moduleRef.close();
  });

  it('commits the writes when the method succeeds', async () => {
    const user = buildUser('Committed User');

    await service.create(user);

    expect(await userRepository.findById(user.id)).not.toBeNull();
  });

  it('rolls back the writes when the method throws', async () => {
    const user = buildUser('Rolled Back User');

    await expect(service.createAndFail(user)).rejects.toThrow('fails after writing');

    expect(await userRepository.findById(user.id)).toBeNull();
  });

  it('REQUIRED: a nested call joins the outer transaction and is rolled back with it', async () => {
    const outerUser = buildUser('Outer User');
    const innerUser = buildUser('Inner User');

    await expect(service.createBothThenFail(outerUser, innerUser, false)).rejects.toThrow();

    expect(await userRepository.findById(outerUser.id)).toBeNull();
    expect(await userRepository.findById(innerUser.id)).toBeNull();
  });

  it('REQUIRES_NEW: a nested call commits on its own even if the outer one fails', async () => {
    const outerUser = buildUser('Outer User');
    const innerUser = buildUser('Independent User');

    await expect(service.createBothThenFail(outerUser, innerUser, true)).rejects.toThrow();

    expect(await userRepository.findById(outerUser.id)).toBeNull();
    expect(await userRepository.findById(innerUser.id)).not.toBeNull();
  });
});
