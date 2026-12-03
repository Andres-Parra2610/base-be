import { Injectable } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { Firestore } from 'firebase-admin/firestore';
import { Transactional } from '@/src/shared/application/transactional.decorator';
import { FirestoreModule } from '@/src/shared/infrastructure/firestore/firestore.module';
import { FirestoreTransactionContext } from '@/src/shared/infrastructure/firestore/firestore-transaction-context';
import { TransactionalExecutor } from '@/src/shared/infrastructure/transactions/transactional-executor';
import { DbTransactionService } from '@/src/shared/infrastructure/transactions/transaction.service';
import { UserRepository } from '@/src/modules/user/domain/repositories/user.repository';
import { FirestoreUserRepository } from '@/src/modules/user/infrastructure/persistence/repositories/firestore-user.repository';
import { UserModel } from '@/src/modules/user/domain/user.model';
import { generateUuidV4 } from '@/src/shared/utils/generate-uuid';
import { TestIntegrationUtils } from '../../utils/test-integration.utils';

const COLLECTION = 'transaction_test';

// Plays the role of a use case doing several writes. Writes go through the active transaction
@Injectable()
class NoteWritesService {
  constructor(
    private readonly firestore: Firestore,
    private readonly transactionContext: FirestoreTransactionContext,
  ) {}

  private write(id: string) {
    this.transactionContext
      .getTransaction()!
      .set(this.firestore.collection(COLLECTION).doc(id), { id });
  }

  @Transactional({ store: 'firestore' })
  async save(id: string) {
    this.write(id);
    return Promise.resolve(id);
  }

  @Transactional({ store: 'firestore' })
  async saveAndFail(id: string) {
    this.write(id);
    return Promise.reject(new Error('fails after writing'));
  }

  @Transactional({ store: 'firestore', propagation: 'REQUIRES_NEW' })
  async saveIndependently(id: string) {
    this.write(id);
    return Promise.resolve(id);
  }

  @Transactional({ store: 'firestore' })
  async saveBothThenFail(outerId: string, innerId: string, innerIsIndependent: boolean) {
    this.write(outerId);
    // Goes through the instance so the inner call is also wrapped
    await (innerIsIndependent ? this.saveIndependently(innerId) : this.save(innerId));
    throw new Error('outer fails after both writes');
  }
}

const buildUser = (fullName: string) =>
  new UserModel({ id: generateUuidV4(), fullName, email: `${generateUuidV4()}@test.com` });

// A use case that writes several users in one Firestore transaction
@Injectable()
class UserBatchService {
  constructor(private readonly userRepository: UserRepository) {}

  @Transactional({ store: 'firestore' })
  async createBoth(first: UserModel, second: UserModel) {
    await this.userRepository.create(first);
    await this.userRepository.create(second);
  }
}

describe('@Transactional({ store: firestore }) (integration)', () => {
  let moduleRef: TestingModule;
  let firestore: Firestore;
  let service: NoteWritesService;

  const exists = async (id: string) =>
    (await firestore.collection(COLLECTION).doc(id).get()).exists;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [FirestoreModule, DiscoveryModule],
      providers: [
        NoteWritesService,
        UserBatchService,
        { provide: UserRepository, useClass: FirestoreUserRepository },
        TransactionalExecutor,
        // Postgres is not under test here
        { provide: DbTransactionService, useValue: {} },
      ],
    }).compile();
    await moduleRef.init(); // wraps @Transactional methods

    firestore = moduleRef.get(Firestore);
    service = moduleRef.get(NoteWritesService);
  });

  beforeEach(() => TestIntegrationUtils.clearFirestore());

  afterAll(async () => {
    await firestore.terminate();
    await moduleRef.close();
  });

  it('commits the writes when the method succeeds', async () => {
    await service.save('committed');

    expect(await exists('committed')).toBe(true);
  });

  it('writes nothing when the method throws', async () => {
    await expect(service.saveAndFail('rolled-back')).rejects.toThrow('fails after writing');

    expect(await exists('rolled-back')).toBe(false);
  });

  it('REQUIRED: a nested call joins the outer transaction and is discarded with it', async () => {
    await expect(service.saveBothThenFail('outer', 'inner', false)).rejects.toThrow();

    expect(await exists('outer')).toBe(false);
    expect(await exists('inner')).toBe(false);
  });

  it('REQUIRES_NEW: a nested call commits on its own even if the outer one fails', async () => {
    await expect(service.saveBothThenFail('outer', 'independent', true)).rejects.toThrow();

    expect(await exists('outer')).toBe(false);
    expect(await exists('independent')).toBe(true);
  });

  it('a use case can create several users in one transaction', async () => {
    const first = buildUser('Ana Perez');
    const second = buildUser('Luis Gomez');

    await moduleRef.get(UserBatchService).createBoth(first, second);

    const userRepository = moduleRef.get(UserRepository);
    expect(await userRepository.findById(first.id)).not.toBeNull();
    expect(await userRepository.findById(second.id)).not.toBeNull();
  });
});
