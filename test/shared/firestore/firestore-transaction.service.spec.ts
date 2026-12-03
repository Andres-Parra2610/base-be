import { Firestore, Transaction } from 'firebase-admin/firestore';
import { FirestoreTransactionContext } from '@/src/shared/infrastructure/firestore/firestore-transaction-context';
import { FirestoreTransactionService } from '@/src/shared/infrastructure/firestore/firestore-transaction.service';

describe('FirestoreTransactionService', () => {
  let transactions: Transaction[];
  let context: FirestoreTransactionContext;
  let service: FirestoreTransactionService;

  beforeEach(() => {
    transactions = [];
    // Fake runTransaction: hands a new transaction object to the callback, like the real one
    const firestore = {
      runTransaction: jest.fn((callback: (transaction: Transaction) => Promise<unknown>) => {
        const transaction = {} as Transaction;
        transactions.push(transaction);
        return callback(transaction);
      }),
    } as unknown as Firestore;
    context = new FirestoreTransactionContext();
    service = new FirestoreTransactionService(firestore, context);
  });

  it('exposes the transaction to the work and clears it afterwards', async () => {
    const seen = await service.executeInTransaction(() =>
      Promise.resolve(context.getTransaction()),
    );

    expect(seen).toBe(transactions[0]);
    expect(context.getTransaction()).toBeUndefined();
  });

  it('REQUIRED (default) joins the active transaction', async () => {
    const inner = await service.executeInTransaction(() =>
      service.executeInTransaction(() => Promise.resolve(context.getTransaction())),
    );

    expect(transactions).toHaveLength(1);
    expect(inner).toBe(transactions[0]);
  });

  it('REQUIRES_NEW opens its own transaction inside another one', async () => {
    const inner = await service.executeInTransaction(() =>
      service.executeInTransaction(() => Promise.resolve(context.getTransaction()), {
        propagation: 'REQUIRES_NEW',
      }),
    );

    expect(transactions).toHaveLength(2);
    expect(inner).toBe(transactions[1]);
  });

  it('rethrows the error of the work', async () => {
    const failure = new Error('boom');

    await expect(service.executeInTransaction(() => Promise.reject(failure))).rejects.toBe(failure);
  });
});
