import { Injectable } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Transactional } from '@/src/shared/application/transactional.decorator';
import { TransactionalExecutor } from '@/src/shared/infrastructure/transactions/transactional-executor';
import { DbTransactionService } from '@/src/shared/infrastructure/transactions/transaction.service';
import { FirestoreTransactionService } from '@/src/shared/infrastructure/firestore/firestore-transaction.service';

@Injectable()
class FakeUseCase {
  readonly prefix = 'saved';

  @Transactional()
  save(name: string) {
    return Promise.resolve(`${this.prefix}:${name}`);
  }

  @Transactional({ propagation: 'REQUIRES_NEW', isolationLevel: 'SERIALIZABLE' })
  audit() {
    return Promise.resolve('audited');
  }

  @Transactional({ store: 'firestore' })
  saveInFirestore() {
    return Promise.resolve('firestore');
  }

  read() {
    return 'plain';
  }
}

describe('TransactionalExecutor', () => {
  let useCase: FakeUseCase;
  let executeInTransaction: jest.Mock;
  let executeInFirestoreTransaction: jest.Mock;

  beforeEach(async () => {
    // Fake services: record the call and run the work directly
    executeInTransaction = jest.fn((work: () => Promise<unknown>) => work());
    executeInFirestoreTransaction = jest.fn((work: () => Promise<unknown>) => work());

    const moduleRef = await Test.createTestingModule({
      imports: [DiscoveryModule],
      providers: [
        FakeUseCase,
        TransactionalExecutor,
        { provide: DbTransactionService, useValue: { executeInTransaction } },
        {
          provide: FirestoreTransactionService,
          useValue: { executeInTransaction: executeInFirestoreTransaction },
        },
      ],
    }).compile();

    await moduleRef.init(); // triggers onApplicationBootstrap
    useCase = moduleRef.get(FakeUseCase);
  });

  it('wraps @Transactional methods with default options', async () => {
    const result = await useCase.save('ana');

    expect(result).toBe('saved:ana'); // keeps `this` and the arguments
    expect(executeInTransaction).toHaveBeenCalledTimes(1);
    expect(executeInTransaction).toHaveBeenCalledWith(expect.any(Function), {});
  });

  it('passes the decorator options to the transaction service', async () => {
    await useCase.audit();

    expect(executeInTransaction).toHaveBeenCalledWith(expect.any(Function), {
      propagation: 'REQUIRES_NEW',
      isolationLevel: 'SERIALIZABLE',
    });
  });

  it('uses Postgres by default and Firestore with store: firestore', async () => {
    await useCase.save('ana');
    expect(executeInTransaction).toHaveBeenCalledTimes(1);
    expect(executeInFirestoreTransaction).not.toHaveBeenCalled();

    expect(await useCase.saveInFirestore()).toBe('firestore');
    expect(executeInFirestoreTransaction).toHaveBeenCalledWith(expect.any(Function), {
      store: 'firestore',
    });
    expect(executeInTransaction).toHaveBeenCalledTimes(1);
  });

  it('leaves methods without @Transactional untouched', () => {
    expect(useCase.read()).toBe('plain');
    expect(executeInTransaction).not.toHaveBeenCalled();
  });
});
