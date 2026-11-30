import { Test } from '@nestjs/testing';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { DbTransactionContext } from '@/src/shared/infrastructure/transactions/transaction-context';
import { TypeOrmUserRepository } from '@/src/modules/user/infrastructure/persistence/repositories/typeorm-user.repository';
import { UserEntity } from '@/src/modules/user/infrastructure/persistence/user.entity';
import { FilterOperator, PageQuery } from '@/src/shared/domain/pagination';
import { ApplicationError } from '@/src/shared/application/errors';

const userEntities = [
  {
    id: '9fd7314a-36dd-4f46-9550-39280b774f95',
    createdAt: new Date('2026-01-28T19:40:58.950Z'),
    updatedAt: new Date('2026-01-28T19:40:58.950Z'),
    fullName: 'Ana Perez',
    email: 'ana@test.com',
    password: 'hash',
  },
  {
    id: 'bd0a41ad-2db1-4eff-bde0-4bf0f4a75590',
    createdAt: new Date('2026-01-29T15:15:17.458Z'),
    updatedAt: new Date('2026-01-29T15:15:17.458Z'),
    fullName: 'Luis Gomez',
    email: 'luis@test.com',
    password: 'hash',
  },
];

// The query helper is exercised through the repository: this is how every list endpoint uses it
describe('TypeOrmUserRepository.findAll', () => {
  let repository: TypeOrmUserRepository;
  let queryBuilder: jest.Mocked<
    Pick<
      SelectQueryBuilder<UserEntity>,
      'andWhere' | 'orderBy' | 'addOrderBy' | 'skip' | 'take' | 'getManyAndCount'
    >
  >;
  let typeOrmRepository: Pick<Repository<UserEntity>, 'createQueryBuilder'>;

  const findAll = (query: PageQuery) => repository.findAll(query);

  beforeEach(async () => {
    queryBuilder = {
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([userEntities, 2]),
    };
    // createQueryBuilder returns the same object whose methods we assert on
    typeOrmRepository = {
      createQueryBuilder: jest.fn().mockReturnValue(Object.assign(queryBuilder, { alias: 'user' })),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        TypeOrmUserRepository,
        {
          provide: DbTransactionContext,
          useValue: { getEntityManager: () => ({ getRepository: () => typeOrmRepository }) },
        },
      ],
    }).compile();
    repository = moduleRef.get(TypeOrmUserRepository);
  });

  describe('pagination', () => {
    it('defaults to page 1 with 20 rows and reports the effective values', async () => {
      const result = await findAll({});

      expect(queryBuilder.skip).toHaveBeenCalledWith(0);
      expect(queryBuilder.take).toHaveBeenCalledWith(20);
      expect(result).toMatchObject({ total: 2, page: 1, limit: 20 });
      expect(result.data.map((user) => user.email)).toEqual(['ana@test.com', 'luis@test.com']);
    });

    it('never returns the password hash', async () => {
      const result = await findAll({});

      expect(result.data.every((user) => user.password === undefined)).toBe(true);
    });

    it('applies page and limit', async () => {
      await findAll({ page: 3, limit: 10 });

      expect(queryBuilder.skip).toHaveBeenCalledWith(20);
      expect(queryBuilder.take).toHaveBeenCalledWith(10);
    });

    it('caps the limit at 100', async () => {
      const result = await findAll({ limit: 1_000_000 });

      expect(queryBuilder.take).toHaveBeenCalledWith(100);
      expect(result.limit).toBe(100);
    });
  });

  describe('sorting', () => {
    it('sorts by an allowed column with a stable tie-breaker', async () => {
      await findAll({ sortField: 'fullName', order: 'DESC' });

      expect(queryBuilder.orderBy).toHaveBeenCalledWith('user.fullName', 'DESC');
      expect(queryBuilder.addOrderBy).toHaveBeenCalledWith('user.id', 'ASC');
    });

    it('defaults to newest first', async () => {
      await findAll({});

      expect(queryBuilder.orderBy).toHaveBeenCalledWith('user.createdAt', 'DESC');
    });

    it('rejects a column that is not sortable', async () => {
      await expect(findAll({ sortField: 'password' })).rejects.toThrow(ApplicationError);
    });
  });

  describe('search', () => {
    it('matches the text against every searchable column', async () => {
      await findAll({ search: 'ana' });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        '(user.fullName ILIKE :search OR user.email ILIKE :search)',
        { search: '%ana%' },
      );
    });

    it('treats % and _ as literal characters', async () => {
      await findAll({ search: '100%_off' });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(expect.any(String), {
        search: '%100\\%\\_off%',
      });
    });
  });

  describe('filters', () => {
    it.each([
      [FilterOperator.EQ, '='],
      [FilterOperator.GT, '>'],
      [FilterOperator.LT, '<'],
      [FilterOperator.GTE, '>='],
      [FilterOperator.LTE, '<='],
    ])('applies %s as %s with a bound parameter', async (operator, sql) => {
      await findAll({ filters: [{ field: 'createdAt', operator, value: '2026-01-01' }] });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(`user.createdAt ${sql} :filter_0`, {
        filter_0: '2026-01-01',
      });
    });

    it('applies LIKE escaping wildcards', async () => {
      await findAll({ filters: [{ field: 'email', operator: FilterOperator.LIKE, value: 'a_b' }] });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith('user.email ILIKE :filter_0', {
        filter_0: '%a\\_b%',
      });
    });

    it('applies IN with a list', async () => {
      await findAll({
        filters: [{ field: 'email', operator: FilterOperator.IN, value: ['a@x.com', 'b@x.com'] }],
      });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith('user.email IN (:...filter_0)', {
        filter_0: ['a@x.com', 'b@x.com'],
      });
    });

    it('applies IS NULL / IS NOT NULL without a value', async () => {
      await findAll({
        filters: [
          { field: 'email', operator: FilterOperator.IS_NULL },
          { field: 'fullName', operator: FilterOperator.IS_NOT_NULL },
        ],
      });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith('user.email IS NULL');
      expect(queryBuilder.andWhere).toHaveBeenCalledWith('user.fullName IS NOT NULL');
    });

    it('combines several filters with AND, each with its own parameter', async () => {
      await findAll({
        filters: [
          { field: 'fullName', operator: FilterOperator.LIKE, value: 'ana' },
          { field: 'email', operator: FilterOperator.EQ, value: 'ana@test.com' },
        ],
      });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith('user.fullName ILIKE :filter_0', {
        filter_0: '%ana%',
      });
      expect(queryBuilder.andWhere).toHaveBeenCalledWith('user.email = :filter_1', {
        filter_1: 'ana@test.com',
      });
    });

    it.each<[string, PageQuery]>([
      [
        'a column that is not filterable',
        { filters: [{ field: 'password', operator: FilterOperator.EQ, value: 'x' }] },
      ],
      [
        'an injection attempt as field name',
        {
          filters: [{ field: 'email = email OR 1=1 --', operator: FilterOperator.EQ, value: 'x' }],
        },
      ],
      [
        'IN without a list',
        { filters: [{ field: 'email', operator: FilterOperator.IN, value: 'a@x.com' }] },
      ],
      [
        'IN with an empty list',
        { filters: [{ field: 'email', operator: FilterOperator.IN, value: [] }] },
      ],
      [
        'IN with more than 100 values',
        { filters: [{ field: 'email', operator: FilterOperator.IN, value: Array(101).fill('x') }] },
      ],
      [
        'an object as value',
        { filters: [{ field: 'email', operator: FilterOperator.EQ, value: { $ne: null } }] },
      ],
      ['a missing value', { filters: [{ field: 'email', operator: FilterOperator.EQ }] }],
    ])('rejects %s with a 400 error', async (_case, query) => {
      await expect(findAll(query)).rejects.toThrow(ApplicationError);
      expect(queryBuilder.getManyAndCount).not.toHaveBeenCalled();
    });
  });
});
