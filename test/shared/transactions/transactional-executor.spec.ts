import { Injectable } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Transactional } from '@/src/core/decorators/transactional.decorator';
import { TransactionalExecutor } from '@/src/shared/infrastructure/transactional/typeorm/transactional-executor';
import { DbTransactionService } from '@/src/shared/infrastructure/transactional/typeorm/transaction.service';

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

  read() {
    return 'plain';
  }
}

describe('TransactionalExecutor', () => {
  let useCase: FakeUseCase;
  let executeInTransaction: jest.Mock;

  beforeEach(async () => {
    // Fake service: records the call and runs the work directly
    executeInTransaction = jest.fn((work: () => Promise<unknown>) => work());

    const moduleRef = await Test.createTestingModule({
      imports: [DiscoveryModule],
      providers: [
        FakeUseCase,
        TransactionalExecutor,
        { provide: DbTransactionService, useValue: { executeInTransaction } },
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

  it('leaves methods without @Transactional untouched', () => {
    expect(useCase.read()).toBe('plain');
    expect(executeInTransaction).not.toHaveBeenCalled();
  });
});
