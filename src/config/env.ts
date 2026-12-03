import 'dotenv/config';

import * as joi from 'joi';
import { LogLevel, VALID_LOG_LEVELS } from '@/src/shared/infrastructure/logger/log-level';

interface Envs {
  NODE_ENV: string;
  PORT: string;
  DATABASE_HOST: string;
  DATABASE_PORT: string;
  DATABASE_USER: string;
  DATABASE_PASSWORD: string;
  DATABASE_NAME: string;
  JWT_SECRET: string;
  JWT_REFRESH_TOKEN: string;
  LOGGER_LEVEL: LogLevel[];
  DATABASE_SSL: boolean;
  DOCS_USER?: string;
  DOCS_PASSWORD?: string;
  FIREBASE_PROJECT_ID: string;
  FIRESTORE_DATABASE_ID: string;
}
const envSchema = joi
  .object<Envs>({
    NODE_ENV: joi.string().required(),
    PORT: joi.string().required(),
    DATABASE_HOST: joi.string().required(),
    DATABASE_PORT: joi.string().required(),
    DATABASE_USER: joi.string().required(),
    DATABASE_PASSWORD: joi.string().required(),
    DATABASE_NAME: joi.string().required(),
    JWT_SECRET: joi.string().required(),
    JWT_REFRESH_TOKEN: joi.string().required(),
    // Defaults to true only in production
    DATABASE_SSL: joi
      .boolean()
      .default(joi.ref('NODE_ENV', { adjust: (nodeEnv) => nodeEnv === 'production' })),
    DOCS_USER: joi.string().optional(),
    DOCS_PASSWORD: joi.string().min(12).optional(),
    FIREBASE_PROJECT_ID: joi.string().required(),
    FIRESTORE_DATABASE_ID: joi.string().default('(default)'),
    LOGGER_LEVEL: joi
      .string()
      .optional()
      .default('log')
      .custom((value: string) => {
        const levels = value.split(',').map((level) => level.trim());
        const hasInvalidLevel = levels.some(
          (level) => !(VALID_LOG_LEVELS as readonly string[]).includes(level),
        );
        if (hasInvalidLevel) {
          throw new Error(`Invalid log level. Allowed: ${VALID_LOG_LEVELS.join(', ')}`);
        }
        return levels;
      }),
  })
  .unknown(true);

const validation = envSchema.validate({
  ...process.env,
  NODE_ENV: process.env.NODE_ENV,
  PORT: process.env.PORT,
  DATABASE_HOST: process.env.DATABASE_HOST,
  DATABASE_PORT: process.env.DATABASE_PORT,
  DATABASE_USER: process.env.DATABASE_USER,
  DATABASE_PASSWORD: process.env.DATABASE_PASSWORD,
  DATABASE_NAME: process.env.DATABASE_NAME,
  JWT_SECRET: process.env.JWT_SECRET,
  JWT_REFRESH_TOKEN: process.env.JWT_REFRESH_TOKEN,
  LOGGER_LEVEL: process.env.LOGGER_LEVEL,
});
if (validation.error) throw new Error('Config validation issue ' + validation.error.message);

export const env: Envs = validation.value;
