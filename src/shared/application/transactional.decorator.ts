import { SetMetadata } from '@nestjs/common';
import { TransactionalOptions } from '@/src/shared/application/transactional-options.type';

export const TRANSACTIONAL_KEY = Symbol('TRANSACTIONAL_METHOD');

/**
 * Runs the method inside a database transaction (commit on success, rollback on throw).
 * Works on methods of singleton providers (e.g. use cases); TransactionalExecutor wraps them on bootstrap.
 *
 * @example
 * @Transactional()                        // Postgres
 * @Transactional({ store: 'firestore' })  // Firestore (see FirestoreTransactionService for its rules)
 * @Transactional({ propagation: 'REQUIRES_NEW', isolationLevel: 'SERIALIZABLE' })
 */
export function Transactional(options: TransactionalOptions = {}): MethodDecorator {
  return SetMetadata(TRANSACTIONAL_KEY, options);
}
