import { Global, Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { DbTransactionContext } from './transaction-context';
import { DbTransactionService } from './transaction.service';
import { TransactionalExecutor } from './transactional-executor';
import { DatabaseModule } from '../database/database.module';
import { FirestoreModule } from '../firestore/firestore.module';

@Global()
@Module({
  imports: [DatabaseModule, FirestoreModule, DiscoveryModule],
  providers: [DbTransactionContext, DbTransactionService, TransactionalExecutor],
  exports: [DbTransactionContext, DbTransactionService, TransactionalExecutor],
})
export class TransactionsModule {}
