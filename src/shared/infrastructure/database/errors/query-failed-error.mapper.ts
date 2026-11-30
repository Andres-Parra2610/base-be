import { QueryFailedError } from 'typeorm';
import {
  DatabaseError,
  ForeignKeyConstraintError,
  InvalidDataError,
  UniqueConstraintError,
} from './database.errors';
import { PostgresErrorCode } from './postgres-error-code';
import { CONSTRAINT_MESSAGES } from './constraint-messages';

interface PostgresDriverError {
  code: string;
  detail: string;
  table: string;
  constraint?: string;
}

/** Translates a Postgres QueryFailedError into a known DatabaseError (used by the global exception filter). */
export function mapQueryFailedError(error: QueryFailedError): DatabaseError {
  const driverError = error.driverError as unknown as PostgresDriverError;

  switch (driverError.code) {
    case PostgresErrorCode.UniqueViolation:
      return new UniqueConstraintError(
        (driverError.constraint && CONSTRAINT_MESSAGES[driverError.constraint]) ||
          'El registro ya existe',
      );
    case PostgresErrorCode.ForeignKeyViolation:
      return new ForeignKeyConstraintError(driverError.detail);
    case PostgresErrorCode.NotNullViolation:
      return new InvalidDataError(`El campo no puede ser nulo: ${driverError.table}`);
    case PostgresErrorCode.InvalidTextRepresentation:
      return new InvalidDataError('Formato de datos inválido (posiblemente UUID mal formado)');
    default:
      return new DatabaseError('Error de base de datos no manejado', false, error);
  }
}
