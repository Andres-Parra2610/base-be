import { DataSource, EntityManager, QueryRunner } from 'typeorm';
import { DbTransactionService } from '@/src/shared/infrastructure/transactional/typeorm/transaction.service';
import { DbTransactionContext } from '@/src/shared/infrastructure/transactional/typeorm/transaction-context';

// Minimal QueryRunner fake that tracks whether a transaction is open, like the real one
function createQueryRunnerFake() {
  const queryRunner = {
    isTransactionActive: false,
    manager: { name: 'transaction-manager' } as unknown as EntityManager,
    connect: jest.fn(() => Promise.resolve()),
    startTransaction: jest.fn(() => {
      queryRunner.isTransactionActive = true;
      return Promise.resolve();
    }),
    commitTransaction: jest.fn(() => {
      queryRunner.isTransactionActive = false;
      return Promise.resolve();
    }),
    rollbackTransaction: jest.fn(() => {
      queryRunner.isTransactionActive = false;
      return Promise.resolve();
    }),
    release: jest.fn(() => Promise.resolve()),
  };
  return queryRunner;
}

describe('DbTransactionService', () => {
  let queryRunners: ReturnType<typeof createQueryRunnerFake>[];
  let service: DbTransactionService;

  beforeEach(() => {
    queryRunners = [];
    const dataSource = {
      manager: { name: 'default-manager' },
      createQueryRunner: jest.fn(() => {
        const queryRunner = createQueryRunnerFake();
        queryRunners.push(queryRunner);
        return queryRunner as unknown as QueryRunner;
      }),
    } as unknown as DataSource;

    service = new DbTransactionService(dataSource, new DbTransactionContext(dataSource));
  });

  it('commits and releases when the work succeeds', async () => {
    const result = await service.executeInTransaction(() => Promise.resolve('done'));

    const [queryRunner] = queryRunners;
    expect(result).toBe('done');
    expect(queryRunner.startTransaction).toHaveBeenCalledWith('READ COMMITTED');
    expect(queryRunner.commitTransaction).toHaveBeenCalledTimes(1);
    expect(queryRunner.rollbackTransaction).not.toHaveBeenCalled();
    expect(queryRunner.release).toHaveBeenCalledTimes(1);
  });

  it('passes the transaction manager to the work', async () => {
    const receivedManager = await service.executeInTransaction((manager) =>
      Promise.resolve(manager),
    );

    expect(receivedManager).toBe(queryRunners[0].manager);
  });

  it('rolls back, releases and rethrows when the work fails', async () => {
    const failure = new Error('boom');

    await expect(service.executeInTransaction(() => Promise.reject(failure))).rejects.toBe(failure);

    const [queryRunner] = queryRunners;
    expect(queryRunner.commitTransaction).not.toHaveBeenCalled();
    expect(queryRunner.rollbackTransaction).toHaveBeenCalledTimes(1);
    expect(queryRunner.release).toHaveBeenCalledTimes(1);
  });

  it('releases the connection when starting the transaction fails', async () => {
    const failure = new Error('cannot start');
    const work = jest.fn(() => Promise.resolve());
    // Make the next query runner fail on startTransaction
    const pending = service.executeInTransaction(work);
    const [queryRunner] = queryRunners;
    queryRunner.startTransaction.mockRejectedValueOnce(failure);

    await expect(pending).rejects.toBe(failure);
    expect(work).not.toHaveBeenCalled();
    expect(queryRunner.rollbackTransaction).not.toHaveBeenCalled();
    expect(queryRunner.release).toHaveBeenCalledTimes(1);
  });

  it('rethrows the commit error without trying to roll back a closed transaction', async () => {
    const failure = new Error('commit failed');
    const pending = service.executeInTransaction(() => Promise.resolve('done'));
    const [queryRunner] = queryRunners;
    queryRunner.commitTransaction.mockImplementationOnce(() => {
      queryRunner.isTransactionActive = false;
      return Promise.reject(failure);
    });

    await expect(pending).rejects.toBe(failure);
    expect(queryRunner.rollbackTransaction).not.toHaveBeenCalled();
    expect(queryRunner.release).toHaveBeenCalledTimes(1);
  });

  it('uses the requested isolation level', async () => {
    await service.executeInTransaction(() => Promise.resolve(), { isolationLevel: 'SERIALIZABLE' });

    expect(queryRunners[0].startTransaction).toHaveBeenCalledWith('SERIALIZABLE');
  });

  it('REQUIRED (default) joins the active transaction instead of opening a new one', async () => {
    let innerManager: EntityManager | undefined;

    await service.executeInTransaction(() =>
      service.executeInTransaction((manager) => {
        innerManager = manager;
        return Promise.resolve();
      }),
    );

    expect(queryRunners).toHaveLength(1);
    expect(innerManager).toBe(queryRunners[0].manager);
  });

  it('REQUIRES_NEW opens its own transaction even inside another one', async () => {
    let innerManager: EntityManager | undefined;

    await service.executeInTransaction(() =>
      service.executeInTransaction(
        (manager) => {
          innerManager = manager;
          return Promise.resolve();
        },
        { propagation: 'REQUIRES_NEW' },
      ),
    );

    expect(queryRunners).toHaveLength(2);
    expect(innerManager).toBe(queryRunners[1].manager);
    expect(queryRunners[1].commitTransaction).toHaveBeenCalledTimes(1);
  });
});
