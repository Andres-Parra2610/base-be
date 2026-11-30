import { Inject, Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { DbTransactionContext } from '@/src/shared/infrastructure/transactions/transaction-context';
import { TransactionalOptions } from '@/src/shared/application/transactional-options.type';

@Injectable()
export class DbTransactionService {
  constructor(
    @Inject('DATA_SOURCE')
    private readonly dataSource: DataSource,
    private readonly transactionContext: DbTransactionContext,
  ) {}

  /**
   * Runs `work` inside a transaction: commit if it resolves, rollback if it throws.
   * With REQUIRED (default) it joins the active transaction instead of opening a new one.
   */
  async executeInTransaction<T>(
    work: (manager: EntityManager) => Promise<T>,
    options: TransactionalOptions = {},
  ): Promise<T> {
    const { propagation = 'REQUIRED', isolationLevel = 'READ COMMITTED' } = options;

    if (propagation === 'REQUIRED' && this.transactionContext.hasActiveTransaction()) {
      return work(this.transactionContext.getEntityManager());
    }

    const queryRunner = this.dataSource.createQueryRunner();
    try {
      await queryRunner.connect();
      await queryRunner.startTransaction(isolationLevel);

      return await this.transactionContext.runInContext(queryRunner.manager, async () => {
        const result = await work(queryRunner.manager);
        await queryRunner.commitTransaction();
        return result;
      });
    } catch (error) {
      // If connect/start/commit failed there may be nothing to roll back; don't mask the real error
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      throw error;
    } finally {
      await queryRunner.release();
    }
  }
}
