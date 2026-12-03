import { Injectable } from '@nestjs/common';
import { Firestore } from 'firebase-admin/firestore';
import { TransactionalOptions } from '@/src/shared/application/transactional-options.type';
import { FirestoreTransactionContext } from './firestore-transaction-context';

@Injectable()
export class FirestoreTransactionService {
  constructor(
    private readonly firestore: Firestore,
    private readonly transactionContext: FirestoreTransactionContext,
  ) {}

  /**
   * Runs `work` inside a Firestore transaction: commit if it resolves, nothing is written if it throws.
   * With REQUIRED (default) it joins the active transaction instead of opening a new one.
   *
   * Firestore rules that differ from Postgres:
   * - On contention Firestore RE-RUNS `work` (up to 5 times): no external side effects inside (emails, HTTP, Postgres).
   * - All reads must happen before any write.
   * - At most 500 writes per transaction. `isolationLevel` does not apply.
   */
  executeInTransaction<Result>(
    work: () => Promise<Result>,
    options: TransactionalOptions = {},
  ): Promise<Result> {
    const { propagation = 'REQUIRED' } = options;

    if (propagation === 'REQUIRED' && this.transactionContext.getTransaction()) {
      return work();
    }

    return this.firestore.runTransaction((transaction) =>
      this.transactionContext.run(transaction, work),
    );
  }
}
