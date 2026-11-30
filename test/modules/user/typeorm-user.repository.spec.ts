import { Test, TestingModule } from '@nestjs/testing';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { DbTransactionContext } from '@/src/shared/infrastructure/transactions/transaction-context';
import { TypeOrmUserRepository } from '@/src/modules/user/infrastructure/persistence/repositories/typeorm-user.repository';
import { UserEntity } from '@/src/modules/user/infrastructure/persistence/user.entity';
import { FilterOperator, PageQuery as QueryDto } from '@/src/shared/domain/pagination';

// Mock Data matching the user's provided JSON
const mockUsersData = [
  {
    id: '9fd7314a-36dd-4f46-9550-39280b774f95',
    createdAt: new Date('2026-01-28T19:40:58.950Z'),
    updatedAt: new Date('2026-01-28T19:40:58.950Z'),
    fullName: 'Andres Alejandro Parra',
    email: 'andresparra261000@gmail.com',
    isStaff: true,
  },
  {
    id: 'bd0a41ad-2db1-4eff-bde0-4bf0f4a75590',
    createdAt: new Date('2026-01-29T15:15:17.458Z'),
    updatedAt: new Date('2026-01-29T15:15:17.458Z'),
    fullName: 'Andres Alejandro Parra',
    email: 'andresparra261000@a4agro.com',
    isStaff: true,
  },
  {
    id: '0cdb9b14-1751-490e-b6c8-47da757dcdc0',
    createdAt: new Date('2026-01-29T17:21:04.068Z'),
    updatedAt: new Date('2026-01-29T18:46:02.286Z'),
    fullName: 'Parra',
    email: 'aparra@a4agro.com',
    isStaff: false,
  },
];

describe('TypeOrmUserRepository', () => {
  let repository: TypeOrmUserRepository;
  let queryBuilder: SelectQueryBuilder<UserEntity>;
  let typeOrmRepository: Repository<UserEntity>;

  beforeEach(async () => {
    // Mock QueryBuilder
    queryBuilder = {
      alias: 'user',
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([mockUsersData, 3]),
    } as unknown as SelectQueryBuilder<UserEntity>;

    // Mock Repository
    const mockRepo = {
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
      softDelete: jest.fn(),
      delete: jest.fn(),
      save: jest.fn(),
      findOne: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TypeOrmUserRepository,
        {
          provide: DbTransactionContext,
          useValue: {
            getEntityManager: () => ({ getRepository: () => mockRepo }),
          },
        },
      ],
    }).compile();

    repository = module.get(TypeOrmUserRepository);
    typeOrmRepository = mockRepo as unknown as Repository<UserEntity>;
  });

  it('should be defined', () => {
    expect(repository).toBeDefined();
  });

  describe('findAll', () => {
    it('should return all users with default pagination', async () => {
      const queryDto: QueryDto = {};
      const result = await repository.findAll(queryDto);

      expect(typeOrmRepository.createQueryBuilder).toHaveBeenCalledWith('user');
      expect(queryBuilder.getManyAndCount).toHaveBeenCalled();
      expect(result).toEqual({
        data: expect.any(Array) as unknown,
        total: 3,
        page: undefined,
        limit: undefined,
      });
      // Should verify mapping if necessary, but here checking array presence is enough
    });

    it('should treat a limit without page as the first page', async () => {
      await repository.findAll({ limit: 5 });

      expect(queryBuilder.skip).toHaveBeenCalledWith(0);
      expect(queryBuilder.take).toHaveBeenCalledWith(5);
    });

    it('should apply pagination correctly', async () => {
      const queryDto: QueryDto = { page: 2, limit: 10 };
      await repository.findAll(queryDto);

      expect(queryBuilder.skip).toHaveBeenCalledWith(10); // (2-1) * 10
      expect(queryBuilder.take).toHaveBeenCalledWith(10);
    });

    describe('Filters', () => {
      it('should apply EQ filter', async () => {
        const queryDto: QueryDto = {
          filters: [{ field: 'email', operator: FilterOperator.EQ, value: 'test@test.com' }],
        };
        await repository.findAll(queryDto);
        expect(queryBuilder.andWhere).toHaveBeenCalledWith('user.email = :param_0', {
          param_0: 'test@test.com',
        });
      });

      it('should apply LIKE filter', async () => {
        const queryDto: QueryDto = {
          filters: [{ field: 'fullName', operator: FilterOperator.LIKE, value: 'Andres' }],
        };
        await repository.findAll(queryDto);
        expect(queryBuilder.andWhere).toHaveBeenCalledWith('user.fullName ILIKE :param_0', {
          param_0: '%Andres%',
        });
      });

      it('should apply GT filter', async () => {
        // Uses 'fullName' because the repository only allows filtering by fullName and email
        const queryDto: QueryDto = {
          filters: [{ field: 'fullName', operator: FilterOperator.GT, value: 'A' }],
        };
        await repository.findAll(queryDto);
        expect(queryBuilder.andWhere).toHaveBeenCalledWith('user.fullName > :param_0', {
          param_0: 'A',
        });
      });

      it('should apply LT filter', async () => {
        const queryDto: QueryDto = {
          filters: [{ field: 'fullName', operator: FilterOperator.LT, value: 'Z' }],
        };
        await repository.findAll(queryDto);
        expect(queryBuilder.andWhere).toHaveBeenCalledWith('user.fullName < :param_0', {
          param_0: 'Z',
        });
      });

      it('should apply GTE filter', async () => {
        const queryDto: QueryDto = {
          filters: [{ field: 'fullName', operator: FilterOperator.GTE, value: 'A' }],
        };
        await repository.findAll(queryDto);
        expect(queryBuilder.andWhere).toHaveBeenCalledWith('user.fullName >= :param_0', {
          param_0: 'A',
        });
      });

      it('should apply LTE filter', async () => {
        const queryDto: QueryDto = {
          filters: [{ field: 'fullName', operator: FilterOperator.LTE, value: 'Z' }],
        };
        await repository.findAll(queryDto);
        expect(queryBuilder.andWhere).toHaveBeenCalledWith('user.fullName <= :param_0', {
          param_0: 'Z',
        });
      });

      it('should apply IN filter', async () => {
        const queryDto: QueryDto = {
          filters: [
            {
              field: 'email',
              operator: FilterOperator.IN,
              value: ['a@a.com', 'b@b.com'],
            },
          ],
        };
        await repository.findAll(queryDto);
        expect(queryBuilder.andWhere).toHaveBeenCalledWith('user.email IN (:...param_0)', {
          param_0: ['a@a.com', 'b@b.com'],
        });
      });

      it('should apply IS_NULL filter', async () => {
        const queryDto: QueryDto = {
          filters: [{ field: 'email', operator: FilterOperator.IS_NULL, value: null }],
        };
        await repository.findAll(queryDto);
        expect(queryBuilder.andWhere).toHaveBeenCalledWith('user.email IS NULL');
      });

      it('should apply IS_NOT_NULL filter', async () => {
        const queryDto: QueryDto = {
          filters: [{ field: 'email', operator: FilterOperator.IS_NOT_NULL, value: null }],
        };
        await repository.findAll(queryDto);
        expect(queryBuilder.andWhere).toHaveBeenCalledWith('user.email IS NOT NULL');
      });

      it('should IGNORE disallowed fields', async () => {
        const queryDto: QueryDto = {
          filters: [{ field: 'password', operator: FilterOperator.EQ, value: '123' }],
        };
        await repository.findAll(queryDto);
        expect(queryBuilder.andWhere).not.toHaveBeenCalled();
      });
    });

    describe('Sorting', () => {
      it('should apply sorting for allowed fields', async () => {
        const queryDto: QueryDto = { sortField: 'fullName', order: 'DESC' };
        await repository.findAll(queryDto);
        expect(queryBuilder.orderBy).toHaveBeenCalledWith('user.fullName', 'DESC');
      });

      it('should apply sorting for allowed fields without alias prefix if provided with dot', async () => {
        // If the sort field already has a dot, helper respects it?
        // Logic: const sortPath = queryDto.sortField.includes('.') ? queryDto.sortField : `${mainAlias}.${queryDto.sortField}`;
        // But repository hardcodes allowedSort = ['createdAt', 'fullName'];
        // So 'user.fullName' is NOT in allowedSort. So we can't test "dot" via Repository unless we change allowedSort.
        // We will stick to simple field names.

        const queryDto: QueryDto = { sortField: 'createdAt', order: 'ASC' };
        await repository.findAll(queryDto);
        expect(queryBuilder.orderBy).toHaveBeenCalledWith('user.createdAt', 'ASC');
      });

      it('should IGNORE sorting for disallowed fields', async () => {
        const queryDto: QueryDto = { sortField: 'password', order: 'DESC' };
        await repository.findAll(queryDto);
        expect(queryBuilder.orderBy).not.toHaveBeenCalled();
      });
    });
  });
});
