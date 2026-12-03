import { FieldPath, Query } from 'firebase-admin/firestore';
import { FilterOperator, PageQuery } from '@/src/shared/domain/pagination';
import { ApplicationError } from '@/src/shared/application/errors';
import {
  FirestoreQueryableFields,
  FirestoreQueryHelper,
} from '@/src/shared/infrastructure/firestore/firestore-query.helper';

const FIELDS: FirestoreQueryableFields = {
  filterable: ['email', 'createdAt', 'age'],
  sortable: ['email', 'createdAt'],
  fieldTypes: { createdAt: 'date', age: 'number' },
};

describe('FirestoreQueryHelper.findPage', () => {
  let query: jest.Mocked<Pick<Query, 'where' | 'orderBy' | 'offset' | 'limit' | 'get' | 'count'>>;

  beforeEach(() => {
    // Every builder method returns the same mock so calls can be asserted in one place
    query = {
      where: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      offset: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      get: jest.fn().mockResolvedValue({ docs: ['doc'] }),
      count: jest.fn().mockReturnValue({
        get: jest.fn().mockResolvedValue({ data: () => ({ count: 7 }) }),
      }),
    };
  });

  const findPage = (pageQuery: PageQuery) =>
    FirestoreQueryHelper.findPage(query as unknown as Query, pageQuery, FIELDS);

  it('defaults to page 1, 20 docs, newest first with a stable tie-breaker', async () => {
    const page = await findPage({});

    expect(query.orderBy).toHaveBeenNthCalledWith(1, 'createdAt', 'desc');
    expect(query.orderBy).toHaveBeenNthCalledWith(2, FieldPath.documentId(), 'asc');
    expect(query.offset).toHaveBeenCalledWith(0);
    expect(query.limit).toHaveBeenCalledWith(20);
    expect(page).toEqual({ data: ['doc'], total: 7, page: 1, limit: 20 });
  });

  it('applies page, capped limit and sort', async () => {
    await findPage({ page: 3, limit: 1000, sortField: 'email', order: 'DESC' });

    expect(query.orderBy).toHaveBeenNthCalledWith(1, 'email', 'desc');
    expect(query.offset).toHaveBeenCalledWith(200);
    expect(query.limit).toHaveBeenCalledWith(100);
  });

  it('maps operators and converts declared field types', async () => {
    // One range field per query (Firestore rule), so each range operator goes in its own call
    await findPage({
      filters: [
        { field: 'email', operator: FilterOperator.EQ, value: 'ana@test.com' },
        { field: 'email', operator: FilterOperator.IN, value: ['a@x.com', 'b@x.com'] },
        { field: 'age', operator: FilterOperator.GTE, value: '18' },
      ],
    });
    await findPage({
      filters: [{ field: 'createdAt', operator: FilterOperator.LT, value: '2026-01-01' }],
    });
    await findPage({ filters: [{ field: 'email', operator: FilterOperator.IS_NOT_NULL }] });

    expect(query.where).toHaveBeenCalledWith('email', '==', 'ana@test.com');
    expect(query.where).toHaveBeenCalledWith('age', '>=', 18);
    expect(query.where).toHaveBeenCalledWith('createdAt', '<', new Date('2026-01-01'));
    expect(query.where).toHaveBeenCalledWith('email', 'in', ['a@x.com', 'b@x.com']);
    expect(query.where).toHaveBeenCalledWith('email', '!=', null);
  });

  it('without sortField, orders by the range field first (Firestore requires it)', async () => {
    await findPage({ filters: [{ field: 'email', operator: FilterOperator.IS_NOT_NULL }] });

    expect(query.orderBy).toHaveBeenNthCalledWith(1, 'email', 'desc');
  });

  it.each<[string, PageQuery]>([
    [
      'a range filter with sorting by another field',
      {
        filters: [{ field: 'createdAt', operator: FilterOperator.GTE, value: '2026-01-01' }],
        sortField: 'email',
      },
    ],
    [
      'range filters on two different fields',
      {
        filters: [
          { field: 'createdAt', operator: FilterOperator.GTE, value: '2026-01-01' },
          { field: 'age', operator: FilterOperator.LT, value: '30' },
        ],
      },
    ],
    ['free-text search', { search: 'ana' }],
    [
      'the like operator',
      { filters: [{ field: 'email', operator: FilterOperator.LIKE, value: 'a' }] },
    ],
    [
      'a column that is not filterable',
      { filters: [{ field: 'password', operator: FilterOperator.EQ, value: 'x' }] },
    ],
    ['a column that is not sortable', { sortField: 'password' }],
    [
      'IN with more than 30 values',
      { filters: [{ field: 'email', operator: FilterOperator.IN, value: Array(31).fill('x') }] },
    ],
    [
      'an object as value',
      { filters: [{ field: 'email', operator: FilterOperator.EQ, value: { $ne: null } }] },
    ],
    [
      'an invalid date',
      { filters: [{ field: 'createdAt', operator: FilterOperator.GT, value: 'yesterday' }] },
    ],
    [
      'an invalid number',
      { filters: [{ field: 'age', operator: FilterOperator.GT, value: 'old' }] },
    ],
  ])('rejects %s with a 400 error', async (_case, pageQuery) => {
    await expect(findPage(pageQuery)).rejects.toThrow(ApplicationError);
    expect(query.get).not.toHaveBeenCalled();
  });
});
