import { QueryFailedError } from 'typeorm';
import { ClsServiceManager } from 'nestjs-cls';
import { AUTH_USER_CONTEXT_KEY } from '@/src/shared/domain/auth-user';
import { UserRepository } from '@/src/modules/user/domain/repositories/user.repository';
import { UserModel } from '@/src/modules/user/domain/user.model';
import { FilterOperator } from '@/src/shared/domain/pagination';
import { generateUuidV4 } from '@/src/shared/utils/generate-uuid';
import { UniqueConstraintError } from '@/src/shared/infrastructure/database/errors/database.errors';
import { mapQueryFailedError } from '@/src/shared/infrastructure/database/errors/query-failed-error.mapper';

export interface UserRepositoryContractContext {
  repository: UserRepository;
  clear: () => Promise<void>;
}

const buildUser = (fullName: string, email = `${generateUuidV4()}@test.com`) =>
  new UserModel({ id: generateUuidV4(), fullName, email, password: 'hashed-password' });

// What the exception filter does: Postgres errors are mapped there, Firestore throws them directly
const asHttpError = (error: unknown) =>
  error instanceof QueryFailedError ? mapQueryFailedError(error as QueryFailedError) : error;

/**
 * The behaviour every UserRepository adapter must have. Running it against each adapter is what
 * guarantees that use cases don't notice where users are stored.
 */
export function describeUserRepositoryContract(
  adapterName: string,
  getContext: () => UserRepositoryContractContext,
) {
  describe(`UserRepository contract: ${adapterName}`, () => {
    let repository: UserRepository;

    beforeEach(async () => {
      const context = getContext();
      repository = context.repository;
      await context.clear();
    });

    it('creates a user and finds it by id without the password', async () => {
      const user = buildUser('Ana Perez');

      const created = await repository.create(user);
      const found = await repository.findById(user.id);

      expect(created.password).toBeUndefined();
      expect(found).toMatchObject({ id: user.id, fullName: 'Ana Perez', email: user.email });
      expect(found?.password).toBeUndefined();
      expect(found?.createdAt).toBeInstanceOf(Date);
    });

    it('returns null for an unknown id or email', async () => {
      expect(await repository.findById(generateUuidV4())).toBeNull();
      expect(await repository.findByEmail('nobody@test.com')).toBeNull();
    });

    it('returns the password hash only when asked for', async () => {
      const user = buildUser('Ana Perez');
      await repository.create(user);

      expect((await repository.findByEmail(user.email))?.password).toBeUndefined();
      expect((await repository.findByEmail(user.email, { withPassword: true }))?.password).toBe(
        'hashed-password',
      );
    });

    it('updates a user read without password and keeps the stored hash', async () => {
      const user = buildUser('Ana Perez');
      await repository.create(user);

      const found = (await repository.findById(user.id))!;
      await repository.update(found.cloneWith({ fullName: 'Ana Gomez' }));

      const updated = await repository.findByEmail(user.email, { withPassword: true });
      expect(updated?.fullName).toBe('Ana Gomez');
      expect(updated?.password).toBe('hashed-password');
    });

    it('rejects a duplicated email as a unique constraint error (409)', async () => {
      await repository.create(buildUser('Ana Perez', 'ana@test.com'));

      const error: unknown = await repository
        .create(buildUser('Other Ana', 'ana@test.com'))
        .catch((caught: unknown) => caught);

      expect(asHttpError(error)).toBeInstanceOf(UniqueConstraintError);
    });

    it('rejects the same email with different casing (409)', async () => {
      await repository.create(buildUser('Ana Perez', 'ana@test.com'));

      const error: unknown = await repository
        .create(buildUser('Other Ana', 'ANA@Test.com'))
        .catch((caught: unknown) => caught);

      expect(asHttpError(error)).toBeInstanceOf(UniqueConstraintError);
    });

    it('soft-deletes: the user disappears from every read', async () => {
      const user = buildUser('Ana Perez');
      await repository.create(user);

      await repository.delete(user.id);

      expect(await repository.findById(user.id)).toBeNull();
      expect(await repository.findByEmail(user.email)).toBeNull();
      expect((await repository.findAll({})).total).toBe(0);
    });

    it('records who created and updated the user (from the authenticated request)', async () => {
      const cls = ClsServiceManager.getClsService();
      const asUser = <Result>(id: string, work: () => Promise<Result>) =>
        cls.run(() => {
          cls.set(AUTH_USER_CONTEXT_KEY, { id });
          return work();
        });
      const user = buildUser('Ana Perez');

      await asUser('creator-id', () => repository.create(user));
      const found = (await repository.findById(user.id))!;
      await asUser('editor-id', () =>
        repository.update(found.cloneWith({ fullName: 'Ana Gomez' })),
      );

      expect(await repository.findById(user.id)).toMatchObject({
        createdBy: 'creator-id',
        updatedBy: 'editor-id',
      });
    });

    it('deleting an unknown or already deleted id does not fail', async () => {
      const user = buildUser('Ana Perez');
      await repository.create(user);
      await repository.delete(user.id);

      await expect(repository.delete(user.id)).resolves.toBeUndefined();
      await expect(repository.delete(generateUuidV4())).resolves.toBeUndefined();
    });

    it('updating a user deleted in the meantime does not bring it back', async () => {
      const user = buildUser('Ana Perez');
      await repository.create(user);
      const found = (await repository.findById(user.id))!;

      await repository.delete(user.id); // another request deletes it
      await repository.update(found.cloneWith({ fullName: 'Ana Gomez' }));

      expect(await repository.findById(user.id)).toBeNull();
    });

    it('two concurrent creates with the same email: exactly one wins', async () => {
      const results = await Promise.allSettled([
        repository.create(buildUser('Ana Uno', 'race@test.com')),
        repository.create(buildUser('Ana Dos', 'race@test.com')),
      ]);

      const rejected = results.filter((result) => result.status === 'rejected');
      expect(rejected).toHaveLength(1);
      expect(asHttpError(rejected[0].reason)).toBeInstanceOf(UniqueConstraintError);
      expect((await repository.findAll({})).total).toBe(1);
    });

    it('create with an id that already exists does not overwrite it', async () => {
      const user = buildUser('Ana Perez');
      await repository.create(user);

      const sameId = new UserModel({ ...user, fullName: 'Intruso', email: 'other@test.com' });
      await repository.create(sameId).catch(() => undefined);

      expect((await repository.findById(user.id))?.fullName).toBe('Ana Perez');
    });

    describe('findAll', () => {
      beforeEach(async () => {
        for (const name of ['Carla Diaz', 'Ana Perez', 'Bruno Lopez']) {
          await repository.create(buildUser(name, `${name.split(' ')[0].toLowerCase()}@test.com`));
        }
      });

      it('paginates and reports the total', async () => {
        const firstPage = await repository.findAll({ page: 1, limit: 2 });
        const secondPage = await repository.findAll({ page: 2, limit: 2 });

        expect(firstPage).toMatchObject({ total: 3, page: 1, limit: 2 });
        expect(firstPage.data).toHaveLength(2);
        expect(secondPage.data).toHaveLength(1);
        const allIds = [...firstPage.data, ...secondPage.data].map((user) => user.id);
        expect(new Set(allIds).size).toBe(3);
      });

      it('sorts by an allowed column', async () => {
        const page = await repository.findAll({ sortField: 'fullName', order: 'ASC' });

        expect(page.data.map((user) => user.fullName)).toEqual([
          'Ana Perez',
          'Bruno Lopez',
          'Carla Diaz',
        ]);
      });

      it('filters with eq and in', async () => {
        const byEmail = await repository.findAll({
          filters: [{ field: 'email', operator: FilterOperator.EQ, value: 'ana@test.com' }],
        });
        const byList = await repository.findAll({
          filters: [
            {
              field: 'email',
              operator: FilterOperator.IN,
              value: ['ana@test.com', 'carla@test.com'],
            },
          ],
          sortField: 'fullName',
        });

        expect(byEmail.data.map((user) => user.fullName)).toEqual(['Ana Perez']);
        expect(byList.data.map((user) => user.fullName)).toEqual(['Ana Perez', 'Carla Diaz']);
      });

      it('filters a date column with a value sent as text', async () => {
        const page = await repository.findAll({
          filters: [{ field: 'createdAt', operator: FilterOperator.GTE, value: '2000-01-01' }],
        });

        expect(page.total).toBe(3);
      });

      it('filters with is not null using the default order', async () => {
        const page = await repository.findAll({
          filters: [{ field: 'email', operator: FilterOperator.IS_NOT_NULL }],
        });

        expect(page.total).toBe(3);
        expect(page.data).toHaveLength(3);
      });
    });
  });
}
