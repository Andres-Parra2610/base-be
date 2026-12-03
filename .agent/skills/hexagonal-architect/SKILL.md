---
name: hexagonal-architect
description: Generates or reviews NestJS modules for this project following its pragmatic Hexagonal Architecture with vertical slices. Use when creating a module, a use case, a repository, or when deciding where a file belongs.
---

# Hexagonal Architect

The source of truth is [ARCHITECTURE.md](../../../ARCHITECTURE.md). Read it first; this skill only summarizes how to apply it.

## Start from the generator

For a resource with its own data (User, Product, Order) run `pnpm generate:module <kebab-name>` and then edit the
generated files. Don't hand-write the boilerplate.

For a functional module that owns no data (Auth, Notifications): create only `application/` (use cases + ports for
external services as abstract classes) and `infrastructure/` (controller, adapters). No entity, no repository.

## Rules you must not break (checked by `pnpm lint:deps`)

1. No circular imports.
2. `src/shared/**` never imports `src/modules/**`.
3. `domain/` is pure TypeScript: no Nest, TypeORM or class-validator.
4. `application/` never imports `infrastructure/`. It depends on ports (abstract classes in `domain/repositories/` or `application/`).
5. Another module is imported **only** through `src/modules/<name>/index.ts`.
6. Modules export **only use cases** (plus the types in their signatures). Repositories are private to their module.
7. Each module registers its own repositories in `<name>.module.ts`: `{ provide: XRepository, useClass: TypeOrmXRepository }`.

## Where things go

| Need                                   | File                                                                    |
| :------------------------------------- | :---------------------------------------------------------------------- |
| Business rule / invariant              | `domain/<x>.model.ts` (throw `DomainError`)                             |
| Data access contract                   | `domain/repositories/<x>.repository.ts` (abstract class)                |
| One operation                          | `application/<verb>-<x>.use-case.ts` (`@Injectable()`, `execute()`)     |
| Several writes that must be atomic     | `@Transactional()` on the use case method                               |
| HTTP endpoint + validation             | `infrastructure/http/<x>.controller.ts`, `dto/*.dto.ts` implementing the use case input |
| TypeORM entity / adapter               | `infrastructure/persistence/<x>.entity.ts`, `repositories/typeorm-<x>.repository.ts` |
| Firestore adapter                      | `infrastructure/persistence/repositories/firestore-<x>.repository.ts` (copy `firestore-user.repository.ts`; read "Storage" in ARCHITECTURE.md) |
| Data needed from another module        | Inject a use case that module exports via its `index.ts`; if it doesn't exist, add it there |

## Before finishing

Run `pnpm lint`, `pnpm lint:deps`, `pnpm test` and `pnpm build`.
