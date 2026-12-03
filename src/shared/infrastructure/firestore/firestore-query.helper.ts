import { FieldPath, Query, QueryDocumentSnapshot, WhereFilterOp } from 'firebase-admin/firestore';
import { FilterOperator, FilterRule, Page, PageQuery } from '@/src/shared/domain/pagination';
import { ApplicationError } from '@/src/shared/application/errors';
import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  QueryableFields,
} from '@/src/shared/infrastructure/database/typeorm-query.helper';

// Firestore's own limit for `in`
const MAX_IN_VALUES = 30;

type FieldType = 'date' | 'number' | 'boolean';

export interface FirestoreQueryableFields extends Omit<QueryableFields, 'searchable'> {
  /**
   * Query params arrive as strings. Postgres casts them; Firestore compares types strictly,
   * so a string never matches a Timestamp or a number. Declare non-string fields here.
   */
  fieldTypes?: Record<string, FieldType>;
}

const WHERE_OPERATOR: Partial<Record<FilterOperator, WhereFilterOp>> = {
  [FilterOperator.EQ]: '==',
  [FilterOperator.GT]: '>',
  [FilterOperator.LT]: '<',
  [FilterOperator.GTE]: '>=',
  [FilterOperator.LTE]: '<=',
};

// Operators Firestore treats as inequalities (they constrain the sort order)
const RANGE_OPERATORS = [
  FilterOperator.GT,
  FilterOperator.LT,
  FilterOperator.GTE,
  FilterOperator.LTE,
  FilterOperator.IS_NOT_NULL,
];

type Scalar = string | number | boolean;
const isScalar = (value: unknown): value is Scalar =>
  ['string', 'number', 'boolean'].includes(typeof value);

/** Firestore counterpart of TypeOrmQueryHelper: same PageQuery, same 400 errors, fewer operators. */
export class FirestoreQueryHelper {
  /**
   * Firestore has no ILIKE: `search` and the `like` operator are rejected with 400.
   * Every filter + sort combination needs a composite index in production (the emulator doesn't);
   * a missing one fails with an error that contains the link to create it.
   */
  static async findPage(
    baseQuery: Query,
    query: PageQuery,
    fields: FirestoreQueryableFields,
  ): Promise<Page<QueryDocumentSnapshot>> {
    if (query.search) {
      throw new ApplicationError('La búsqueda de texto no está disponible para este recurso');
    }

    let filteredQuery = baseQuery;
    for (const filter of query.filters ?? []) {
      this.assertAllowed(filter.field, fields.filterable, 'filtrar');
      filteredQuery = this.applyFilter(filteredQuery, filter, fields.fieldTypes?.[filter.field]);
    }

    if (query.sortField) this.assertAllowed(query.sortField, fields.sortable, 'ordenar');
    // Firestore needs the first orderBy on the range/!= field; otherwise the query fails (the emulator hangs)
    const rangeField = this.getRangeField(query.filters ?? []);
    if (rangeField && query.sortField && query.sortField !== rangeField) {
      throw new ApplicationError(
        `Al filtrar por rango en '${rangeField}' solo se puede ordenar por '${rangeField}'`,
      );
    }
    const sortedQuery = query.sortField
      ? filteredQuery.orderBy(query.sortField, query.order === 'DESC' ? 'desc' : 'asc')
      : filteredQuery.orderBy(rangeField ?? 'createdAt', 'desc');

    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);

    // shortcut: offset is billed as reads for every skipped doc, switch to cursors (startAfter) if collections grow large
    const [snapshot, countSnapshot] = await Promise.all([
      sortedQuery
        // Tie-breaker: without a unique last key, documents can repeat or vanish between pages
        .orderBy(FieldPath.documentId(), 'asc')
        .offset((page - 1) * limit)
        .limit(limit)
        .get(),
      filteredQuery.count().get(),
    ]);

    return { data: snapshot.docs, total: countSnapshot.data().count, page, limit };
  }

  /** The single field with a range or != filter, if any. Two different ones are rejected */
  private static getRangeField(filters: FilterRule[]): string | undefined {
    const rangeFields = new Set(
      filters
        .filter((filter) => RANGE_OPERATORS.includes(filter.operator))
        .map((filter) => filter.field),
    );
    if (rangeFields.size > 1) {
      throw new ApplicationError('Solo se puede filtrar por rango en un campo a la vez');
    }
    return [...rangeFields][0];
  }

  private static assertAllowed(field: string, allowed: string[], action: string) {
    if (!allowed.includes(field)) {
      throw new ApplicationError(`No se puede ${action} por '${field}'`);
    }
  }

  private static applyFilter(query: Query, filter: FilterRule, type?: FieldType): Query {
    const { field, operator, value } = filter;

    if (operator === FilterOperator.IS_NULL) return query.where(field, '==', null);
    if (operator === FilterOperator.IS_NOT_NULL) return query.where(field, '!=', null);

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
      return query.where(
        field,
        'in',
        value.map((item) => this.convert(item, type)),
      );
    }

    if (operator === FilterOperator.LIKE) {
      throw new ApplicationError(`El filtro 'like' no está disponible para este recurso`);
    }

    if (!isScalar(value)) {
      throw new ApplicationError(`El filtro '${operator}' necesita un único valor`);
    }

    const whereOperator = WHERE_OPERATOR[operator];
    if (!whereOperator) throw new ApplicationError(`Operador no soportado: '${operator}'`);
    return query.where(field, whereOperator, this.convert(value, type));
  }

  private static convert(value: Scalar, type?: FieldType): Scalar | Date {
    if (type === 'date') {
      const date = new Date(String(value));
      if (Number.isNaN(date.getTime())) throw new ApplicationError(`Fecha inválida: '${value}'`);
      return date;
    }
    if (type === 'number') {
      const number = Number(value);
      if (Number.isNaN(number)) throw new ApplicationError(`Número inválido: '${value}'`);
      return number;
    }
    if (type === 'boolean') return value === true || value === 'true';
    return value;
  }
}
