import { Injectable } from '@nestjs/common';
import { Transaction } from 'firebase-admin/firestore';
import { AsyncLocalStorage } from 'node:async_hooks';

/** Holds the active Firestore transaction for the current async flow (same idea as DbTransactionContext) */
@Injectable()
export class FirestoreTransactionContext {
  private readonly storage = new AsyncLocalStorage<Transaction>();

  run<Result>(transaction: Transaction, work: () => Promise<Result>): Promise<Result> {
    return this.storage.run(transaction, work);
  }

  /** undefined when there is no active transaction: repositories then read/write directly */
  getTransaction(): Transaction | undefined {
    return this.storage.getStore();
  }
}
