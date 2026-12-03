import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import { DbTransactionService } from '@/src/shared/infrastructure/transactions/transaction.service';
import { FirestoreTransactionService } from '@/src/shared/infrastructure/firestore/firestore-transaction.service';
import { TRANSACTIONAL_KEY } from '@/src/shared/application/transactional.decorator';
import { TransactionalOptions } from '@/src/shared/application/transactional-options.type';

/**
 * Scans all providers in the application on bootstrap,
 * finds methods marked with @Transactional,
 * and wraps them in transaction logic automatically.
 * Limitation: only singleton providers are scanned (not controllers nor request-scoped providers).
 */
@Injectable()
export class TransactionalExecutor implements OnApplicationBootstrap {
  constructor(
    private readonly discovery: DiscoveryService,
    private readonly scanner: MetadataScanner,
    private readonly reflector: Reflector,
    private readonly dbTransactionService: DbTransactionService,
    private readonly firestoreTransactionService: FirestoreTransactionService,
  ) {}
  onApplicationBootstrap() {
    this.applyTransactionalWrappers();
  }
  private applyTransactionalWrappers() {
    // Get all providers that have instances
    const providers = this.discovery.getProviders().filter((provider) => provider.instance);

    for (const wrapper of providers) {
      const instance = wrapper.instance as Record<string, unknown>;
      const prototype = Object.getPrototypeOf(instance) as object | null;
      if (!prototype) continue;

      // Get all method names from the prototype
      const methodNames = this.scanner.scanFromPrototype(instance, prototype, (name) => name);
      for (const methodName of methodNames) {
        const originalMethod = instance[methodName];
        if (typeof originalMethod !== 'function') continue;
        const options = this.reflector.get<TransactionalOptions | undefined>(
          TRANSACTIONAL_KEY,
          originalMethod,
        );
        if (!options) continue;

        const transactionService =
          options.store === 'firestore'
            ? this.firestoreTransactionService
            : this.dbTransactionService;

        // Replaces the method on the instance: callers that grabbed the method before bootstrap bypass it
        instance[methodName] = (...args: unknown[]) =>
          transactionService.executeInTransaction(
            // Promise.resolve keeps it working if the wrapped method is not async
            () => Promise.resolve(originalMethod.apply(instance, args) as unknown),
            options,
          );
      }
    }
  }
}
