import { ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import { FilterOperator, FilterRule, Page, PageQuery } from '@/src/shared/domain/pagination';
import { ApplicationError } from '@/src/shared/application/errors';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;
const MAX_IN_VALUES = 100;

/** What the client may touch. Field names are entity properties; anything else is rejected with 400. */
export interface QueryableFields {
  filterable: string[];
  sortable: string[];
  /** Fields matched (ILIKE, OR-ed) by the free-text `search` param */
  searchable?: string[];
}

type Scalar = string | number | boolean;

const COMPARISON_SQL: Partial<Record<FilterOperator, string>> = {
  [FilterOperator.EQ]: '=',
  [FilterOperator.GT]: '>',
  [FilterOperator.LT]: '<',
  [FilterOperator.GTE]: '>=',
  [FilterOperator.LTE]: '<=',
};

const isScalar = (value: unknown): value is Scalar =>
  ['string', 'number', 'boolean'].includes(typeof value);

// % and _ are LIKE wildcards: escape them so the client's text is matched literally
const escapeLike = (text: string) => text.replace(/[\\%_]/g, '\\$&');

export class TypeOrmQueryHelper {
  /**
   * Applies filters, free-text search, sorting and pagination from a client PageQuery and runs it.
   * Field names are only interpolated after being checked against `fields`; values are always bound parameters.
   */
  static async findPage<Entity extends ObjectLiteral>(
    queryBuilder: SelectQueryBuilder<Entity>,
    query: PageQuery,
    fields: QueryableFields,
  ): Promise<Page<Entity>> {
    const alias = queryBuilder.alias;
    const column = (field: string) => `${alias}.${field}`;

    query.filters?.forEach((filter, index) => {
      this.assertAllowed(filter.field, fields.filterable, 'filtrar');
      this.applyFilter(queryBuilder, column(filter.field), filter, `filter_${index}`);
    });

    if (query.search && fields.searchable?.length) {
      const matches = fields.searchable.map((field) => `${column(field)} ILIKE :search`);
      queryBuilder.andWhere(`(${matches.join(' OR ')})`, {
        search: `%${escapeLike(query.search)}%`,
      });
    }

    if (query.sortField) {
      this.assertAllowed(query.sortField, fields.sortable, 'ordenar');
      queryBuilder.orderBy(column(query.sortField), query.order ?? 'ASC');
    } else {
      queryBuilder.orderBy(column('createdAt'), 'DESC');
    }
    // Tie-breaker: without a unique last key, rows can repeat or vanish between pages
    queryBuilder.addOrderBy(column('id'), 'ASC');

    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
    queryBuilder.skip((page - 1) * limit).take(limit);

    const [data, total] = await queryBuilder.getManyAndCount();
    return { data, total, page, limit };
  }

  private static assertAllowed(field: string, allowed: string[], action: string) {
    if (!allowed.includes(field)) {
      throw new ApplicationError(`No se puede ${action} por '${field}'`);
    }
  }

  private static applyFilter<Entity extends ObjectLiteral>(
    queryBuilder: SelectQueryBuilder<Entity>,
    columnPath: string,
    filter: FilterRule,
    paramName: string,
  ) {
    const { operator, value } = filter;

    if (operator === FilterOperator.IS_NULL) {
      queryBuilder.andWhere(`${columnPath} IS NULL`);
      return;
    }
    if (operator === FilterOperator.IS_NOT_NULL) {
      queryBuilder.andWhere(`${columnPath} IS NOT NULL`);
      return;
    }

    if (operator === FilterOperator.IN) {
      const isValidList =
        Array.isArray(value) &&
        value.length > 0 &&
        value.length <= MAX_IN_VALUES &&
        value.every(isScalar);
      if (!isValidList) {
        throw new ApplicationError(
          `El filtro 'in' necesita una lista de 1 a ${MAX_IN_VALUES} valores`,
        );
      }
      queryBuilder.andWhere(`${columnPath} IN (:...${paramName})`, { [paramName]: value });
      return;
    }

    if (!isScalar(value)) {
      throw new ApplicationError(`El filtro '${operator}' necesita un único valor`);
    }

    if (operator === FilterOperator.LIKE) {
      queryBuilder.andWhere(`${columnPath} ILIKE :${paramName}`, {
        [paramName]: `%${escapeLike(String(value))}%`,
      });
      return;
    }

    const sqlOperator = COMPARISON_SQL[operator];
    if (!sqlOperator) throw new ApplicationError(`Operador no soportado: '${operator}'`);
    queryBuilder.andWhere(`${columnPath} ${sqlOperator} :${paramName}`, { [paramName]: value });
  }
}
