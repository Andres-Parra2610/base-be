import { Injectable } from '@nestjs/common';
import { ClsServiceManager } from 'nestjs-cls';
import {
  DocumentReference,
  DocumentSnapshot,
  Firestore,
  Query,
  QuerySnapshot,
  Timestamp,
  Transaction,
} from 'firebase-admin/firestore';
import { Page, PageQuery } from '@/src/shared/domain/pagination';
import { AUTH_USER_CONTEXT_KEY, AuthUser } from '@/src/shared/domain/auth-user';
import { FirestoreTransactionContext } from '@/src/shared/infrastructure/firestore/firestore-transaction-context';
import { FirestoreTransactionService } from '@/src/shared/infrastructure/firestore/firestore-transaction.service';
import {
  FirestoreQueryableFields,
  FirestoreQueryHelper,
} from '@/src/shared/infrastructure/firestore/firestore-query.helper';
import { UniqueConstraintError } from '@/src/shared/infrastructure/database/errors/database.errors';
import { CONSTRAINT_MESSAGES } from '@/src/shared/infrastructure/database/errors/constraint-messages';
import { UserModel } from '../../../domain/user.model';
import { FindUserOptions, UserRepository } from '../../../domain/repositories/user.repository';

const COLLECTION = 'users';

// What the client may filter and sort by (never the password). No free-text search in Firestore
const QUERYABLE_FIELDS: FirestoreQueryableFields = {
  filterable: ['fullName', 'email', 'createdAt'],
  sortable: ['fullName', 'email', 'createdAt'],
  fieldTypes: { createdAt: 'date' },
};

@Injectable()
export class FirestoreUserRepository implements UserRepository {
  constructor(
    private readonly firestore: Firestore,
    private readonly transactionContext: FirestoreTransactionContext,
    private readonly transactionService: FirestoreTransactionService,
  ) {}

  private get collection() {
    return this.firestore.collection(COLLECTION);
  }

  // Soft-deleted users are invisible to every read
  private get activeUsers(): Query {
    return this.collection.where('deletedAt', '==', null);
  }

  create(user: UserModel): Promise<UserModel> {
    const authUserId = this.getAuthUserId();
    // create() fails if the id is taken, like the Postgres primary key: never overwrites
    return this.save(user, (transaction, reference) =>
      transaction.create(reference, {
        ...this.toDocument(user),
        deletedAt: null,
        createdBy: authUserId,
        updatedBy: authUserId,
      }),
    );
  }

  update(user: UserModel): Promise<UserModel> {
    const authUserId = this.getAuthUserId();
    // update() never writes deletedAt, so a user deleted meanwhile stays deleted
    return this.save(user, (transaction, reference) =>
      transaction.update(reference, { ...this.toDocument(user), updatedBy: authUserId }),
    );
  }

  /** Like Postgres softDelete: an unknown or already deleted id is a no-op */
  async delete(id: string): Promise<void> {
    const changes = { deletedAt: new Date(), updatedAt: new Date() };
    await this.transactionService.executeInTransaction(async () => {
      const transaction = this.transactionContext.getTransaction()!;
      const snapshot = await transaction.get(this.collection.doc(id));
      if (snapshot.exists && snapshot.get('deletedAt') === null) {
        transaction.update(snapshot.ref, changes);
      }
    });
  }

  async findById(id: string): Promise<UserModel | null> {
    const snapshot = await this.getDocument(this.collection.doc(id));
    if (!snapshot.exists || snapshot.get('deletedAt') !== null) return null;
    return this.toDomain(snapshot);
  }

  async findByEmail(email: string, options?: FindUserOptions): Promise<UserModel | null> {
    const snapshot = await this.getQuery(this.activeUsers.where('email', '==', email).limit(1));
    const document = snapshot.docs[0];
    return document ? this.toDomain(document, options) : null;
  }

  async findAll(query: PageQuery): Promise<Page<UserModel>> {
    const page = await FirestoreQueryHelper.findPage(this.activeUsers, query, QUERYABLE_FIELDS);
    return { ...page, data: page.data.map((document) => this.toDomain(document)) };
  }

  /**
   * Firestore has no unique constraints: the email check and the write share one transaction
   * (joins the use case's one if there is any), so two concurrent requests can't both pass it.
   */
  private save(
    user: UserModel,
    write: (transaction: Transaction, reference: DocumentReference) => void,
  ): Promise<UserModel> {
    return this.transactionService.executeInTransaction(async () => {
      // Like the Postgres constraint, a soft-deleted user's email stays taken
      const sameEmail = await this.getQuery(this.collection.where('email', '==', user.email));
      if (sameEmail.docs.some((document) => document.id !== user.id)) {
        throw new UniqueConstraintError(CONSTRAINT_MESSAGES.UQ_user_email);
      }

      write(this.transactionContext.getTransaction()!, this.collection.doc(user.id));

      return new UserModel({ ...user, password: undefined });
    });
  }

  private getDocument(reference: DocumentReference): Promise<DocumentSnapshot> {
    const transaction = this.transactionContext.getTransaction();
    return transaction ? transaction.get(reference) : reference.get();
  }

  private getQuery(query: Query): Promise<QuerySnapshot> {
    const transaction = this.transactionContext.getTransaction();
    return transaction ? transaction.get(query) : query.get();
  }

  private toDomain(snapshot: DocumentSnapshot, options?: FindUserOptions): UserModel {
    const data = snapshot.data()!;
    return new UserModel({
      id: snapshot.id,
      fullName: data.fullName as string,
      email: data.email as string,
      createdAt: (data.createdAt as Timestamp).toDate(),
      updatedAt: (data.updatedAt as Timestamp).toDate(),
      createdBy: data.createdBy as string | undefined,
      updatedBy: data.updatedBy as string | undefined,
      // The hash never leaves the repository unless explicitly asked for (login)
      password: options?.withPassword ? (data.password as string) : undefined,
    });
  }

  private toDocument(user: UserModel) {
    // Plain object: Firestore rejects class instances. Dates are stored as Timestamps.
    // undefined fields are skipped, so the stored password hash survives an update without one.
    // Audit fields are set by create/update, never taken from the model
    return {
      ...user,
      id: undefined,
      deletedAt: undefined,
      createdBy: undefined,
      updatedBy: undefined,
      deletedBy: undefined,
    };
  }

  // Same source as CreatedBySubscriber in Postgres. null when there is no authenticated user
  private getAuthUserId(): string | null {
    return (
      ClsServiceManager.getClsService()?.get<AuthUser | undefined>(AUTH_USER_CONTEXT_KEY)?.id ??
      null
    );
  }
}
