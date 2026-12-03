# Architecture

Pragmatic **Hexagonal Architecture (ports & adapters)** organized by **vertical slices** (one folder per feature).
The goal is code that is easy to follow: few layers, one obvious place for each thing, and dependencies that only point one way.

The rules below are checked automatically by `pnpm lint:deps` ([dependency-cruiser](.dependency-cruiser.cjs)).

## Layout

```text
src/
├── main.ts · app.module.ts · modules.ts     # bootstrap + list of modules (APP_MODULES)
├── config/                                  # env validation (env.ts), NODE_ENV
├── shared/                                  # kernel used by every module — NEVER imports modules/
│   ├── domain/                              # pure TS: BaseModel, DomainError, AuthUser, PageQuery/Page<T>
│   ├── application/                         # ApplicationError/NotFoundError, @Transactional
│   ├── utils/                               # pure helpers: hashing, uuid, regex, safe-equal
│   └── infrastructure/
│       ├── database/                        # Postgres: DataSource, BaseEntity, migrations, seeders, subscribers, DB error mapping
│       ├── firestore/                       # Firestore: client, transaction context/service, query helper
│       ├── transactions/                    # AsyncLocalStorage transaction context behind @Transactional
│       ├── http/                            # exception filter, validation factory, QueryDto, @Public, docs
│       └── logger/
└── modules/
    └── <feature>/                           # one vertical slice
        ├── index.ts                         # PUBLIC API: the only file other modules may import
        ├── <feature>.module.ts              # wiring: use cases + repositories (private) + controller
        ├── domain/
        │   ├── <feature>.model.ts           # entity with its business rules (pure TS)
        │   └── repositories/                # ports: abstract classes (they are also the DI token)
        ├── application/                     # one @Injectable() class per use case
        └── infrastructure/
            ├── http/                        # controller + DTOs (class-validator, implement the use case input)
            └── persistence/                 # TypeORM entity + repositories/{typeorm,firestore}-*.repository.ts
```

## Dependency rules

```text
infrastructure ──► application ──► domain
      │                 │             │
      └─────────────────┴─────────────┴──► shared (same layer or lower) + shared/utils
```

1. **No circular imports** — anywhere.
2. **`shared/` never imports `modules/`.** What modules share (e.g. the authenticated user) lives in `shared/domain`.
3. **Domain is pure**: only its own domain, `shared/domain` and `shared/utils`. No Nest, TypeORM or class-validator.
4. **Application never imports infrastructure** (its own or shared). It talks to ports. `@Injectable()` and `@Transactional()` are accepted as pragmatic exceptions (they are metadata, not infrastructure).
5. **Modules talk only through `modules/<name>/index.ts`.**
6. **Modules export only use cases.** Repositories are private to their module — never in `exports` nor in `index.ts`. Nobody can write into another module's tables skipping its rules.
7. **Each module owns its repositories.** There is no global repositories module. A module may have several repositories per entity when it needs them (e.g. `UserRepository` for writes, `UserSearchRepository` for complex listings) — don't create them in advance.
8. **Dependencies between modules go one way** and are listed here:
   - `auth → user` (login and refresh use `FindUserByEmailUseCase` / `FindUserByIdUseCase`).

## Conventions

| Thing          | Where / how                                                                                                                                                                                          |
| :------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Port           | `domain/repositories/<x>.repository.ts`: `export abstract class XRepository`                                                                                                                         |
| Adapter        | `infrastructure/persistence/repositories/typeorm-<x>.repository.ts`, mapping (`toDomain`/`toEntity`) as private methods                                                                              |
| Binding        | `{ provide: XRepository, useClass: TypeOrmXRepository }` in `<x>.module.ts`                                                                                                                          |
| Use case       | `application/<verb>-<x>.use-case.ts`, `@Injectable()`, one public `execute()`                                                                                                                        |
| Use case input | `export interface CreateXInput` in the use case file; the DTO `implements` it                                                                                                                        |
| Errors         | `DomainError` (rules) → 400 · `ApplicationError` → 400 · `NotFoundError` → 404 · DB constraint errors → 409/400 (mapped once in `all-exceptions.filter.ts`)                                          |
| Transactions   | `@Transactional()` (Postgres) or `@Transactional({ store: 'firestore' })` on a use case method; repositories read the active transaction from `DbTransactionContext` / `FirestoreTransactionContext` |
| Current user   | `AuthGuard` stores the `AuthUser` in nestjs-cls (`AUTH_USER_CONTEXT_KEY`); audit columns read it                                                                                                     |
| Public route   | `@Public()` on the controller or handler (every route needs a token by default)                                                                                                                      |
| Files          | kebab-case: `create-user.use-case.ts`, `user.repository.ts`, `user.entity.ts`                                                                                                                        |

## List endpoints (query params for the front)

Every `GET` list uses `QueryDto` + `TypeOrmQueryHelper.findPage`. Each repository declares what the client may use in `QUERYABLE_FIELDS` (`filterable`, `sortable`, `searchable`); anything else answers **400**.

| Param                                            | Example                                                                                                    |
| :----------------------------------------------- | :--------------------------------------------------------------------------------------------------------- |
| Pagination (default `limit=20`, max `100`)       | `?page=2&limit=50` → response `{ data, total, page, limit }`                                               |
| Free-text search over the searchable columns     | `?search=ana` (case-insensitive, `%`/`_` are literal)                                                      |
| Sort by a column (default `createdAt DESC`)      | `?sortField=fullName&order=ASC`                                                                            |
| Filter by a column (up to 10, combined with AND) | `?filters[0][field]=email&filters[0][operator]=like&filters[0][value]=gmail`                               |
| Operators                                        | `eq` `like` `gt` `gte` `lt` `lte` `in` `is_null` `is_not_null`                                             |
| `in` (1–100 values)                              | `?filters[0][field]=email&filters[0][operator]=in&filters[0][value][]=a@x.com&filters[0][value][]=b@x.com` |

Field names are only interpolated after the allowlist check and values are always bound parameters, so this is safe against SQL injection. It's intentionally limited (no OR/nesting/joins): when a screen needs more, write a specific use case with explicit params instead of growing this into a query language.

## Storage: Postgres and Firestore

Use cases depend on the port (`UserRepository`), never on a database. Each port can have one adapter per database:

```ts
// user.module.ts: the ONLY line that decides where users live
{ provide: UserRepository, useClass: TypeOrmUserRepository },   // Postgres
{ provide: UserRepository, useClass: FirestoreUserRepository }, // Firestore
```

`test/modules/user/user-repository.contract.ts` is one test suite that runs against both adapters (`pnpm test:int`). It's what guarantees that switching adapters doesn't change what use cases see. A new adapter of a port must pass its contract.

**Transactions**: `@Transactional()` = Postgres, `@Transactional({ store: 'firestore' })` = Firestore. The two databases can't share a transaction. Firestore transactions differ from Postgres ones:

- On contention Firestore **re-runs** the method: no side effects inside (emails, HTTP calls, Postgres writes).
- All reads before any write. A transactional use case that writes and then reads (e.g. creates two users, each create checks the email) fails in Firestore.
- At most 500 writes; `isolationLevel` doesn't apply.

**What a Firestore adapter must do by hand** (see `firestore-user.repository.ts`):

- Unique values (email): check and write inside one transaction. Firestore has no unique constraints.
- Soft delete: store `deletedAt: null` on create and filter `deletedAt == null` on every read.
- Listings: `FirestoreQueryHelper.findPage` takes the same `PageQuery`, but `search` and `like` answer 400 (no ILIKE). Non-string fields must be declared in `fieldTypes`. In production every filter + sort combination needs a composite index; Firestore's error includes the link to create it.
- Audit columns (`createdBy`/`updatedBy`) aren't filled automatically (the Postgres subscriber does that only for TypeORM).

**Storing the same data in both**: don't write to both in one use case. There is no atomicity across databases, so a failed second write leaves them out of sync. Pick one as the source of truth and sync the other asynchronously (outbox or event processed by a Cloud Function or worker). If it's ever needed, it's one more adapter of the same port, and use cases still don't change.

**Removing one of them** from a real project:

- Firestore: delete `src/shared/infrastructure/firestore/`, the `firestore-*` repositories and tests, `FirestoreModule` in `src/modules.ts` and `transactions.module.ts`, the `store` branch in `transactional-executor.ts`, the `FIREBASE_*`/`FIRESTORE_*` env vars, the `firestore-emulator` service, and `pnpm remove firebase-admin`.
- Postgres: delete `src/shared/infrastructure/database/` (keep `errors/database.errors.ts` and `constraint-messages.ts`, which Firestore adapters use) and the TypeORM repositories and entities, `DatabaseModule`, `DbTransactionService` and its branch in the executor, the `DATABASE_*` env vars, and the Postgres services in compose.

## Adding a feature

```bash
pnpm generate:module product-category
```

Creates a working CRUD slice following everything above and registers it in `src/modules.ts`.
Then: add fields to the model/entity/DTO, run `pnpm migration:generate <Name>`, and if another module needs it, export the use case from `<x>.module.ts` **and** `index.ts`.

## Testing

- **Use cases**: plain unit tests with the port mocked — no Nest, no DB (`test/modules/user/update-user.use-case.spec.ts`).
- **Repositories**: unit tests with TypeORM mocked, or integration tests (`*.int-spec.ts`) against Postgres.
- `pnpm test` · `pnpm test:int` (needs `base-db-test` from `compose.local.yml`) · `pnpm lint:deps`.
