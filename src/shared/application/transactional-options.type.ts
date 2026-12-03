import { IsolationLevel } from 'typeorm/driver/types/IsolationLevel';

/**
 * - REQUIRED: joins the active transaction, or opens one if there is none (default)
 * - REQUIRES_NEW: always opens its own transaction, independent of the active one
 */
export type TransactionPropagation = 'REQUIRED' | 'REQUIRES_NEW';

/** Which database the transaction runs on. They can't share one transaction */
export type TransactionStore = 'postgres' | 'firestore';

export interface TransactionalOptions {
  /** Default: postgres */
  store?: TransactionStore;
  propagation?: TransactionPropagation;
  /** Postgres only, when a new transaction is opened. Default: READ COMMITTED */
  isolationLevel?: IsolationLevel;
}
