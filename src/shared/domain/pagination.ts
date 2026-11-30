// Framework-free pagination contract: ports use these types, HTTP DTOs implement them.

export enum FilterOperator {
  EQ = 'eq',
  LIKE = 'like',
  GT = 'gt',
  LT = 'lt',
  IN = 'in',
  GTE = 'gte',
  LTE = 'lte',
  IS_NULL = 'is_null',
  IS_NOT_NULL = 'is_not_null',
}

export interface FilterRule {
  field: string;
  operator: FilterOperator;
  value?: unknown;
}

export interface PageQuery {
  page?: number;
  limit?: number;
  /** Free text matched against the repository's searchable fields */
  search?: string;
  sortField?: string;
  order?: 'ASC' | 'DESC';
  filters?: FilterRule[];
}

export interface Page<T> {
  data: T[];
  total: number;
  page?: number;
  limit?: number;
}
