import { Global, Module } from '@nestjs/common';
import { Firestore } from 'firebase-admin/firestore';
import { FirestoreTransactionContext } from './firestore-transaction-context';
import { FirestoreTransactionService } from './firestore-transaction.service';
import { createFirestore } from './create-firestore';

@Global()
@Module({
  providers: [
    // The Firestore class itself is the DI token: inject it with `private readonly firestore: Firestore`
    { provide: Firestore, useFactory: createFirestore },
    FirestoreTransactionContext,
    FirestoreTransactionService,
  ],
  exports: [Firestore, FirestoreTransactionContext, FirestoreTransactionService],
})
export class FirestoreModule {}
