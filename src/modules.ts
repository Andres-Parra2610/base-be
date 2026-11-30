import { LoggerModule } from './shared/infrastructure/logger/logger.module';
import { DatabaseModule } from './shared/infrastructure/database/database.module';
import { TransactionsModule } from './shared/infrastructure/transactions/transactions.module';
import { HealthModule } from './modules/health';
import { UserModule } from './modules/user';
import { AuthModule } from './modules/auth';

// Platform modules first, then feature modules (each one registers its own providers)
export const APP_MODULES = [
  LoggerModule,
  DatabaseModule,
  TransactionsModule,
  HealthModule,
  UserModule,
  AuthModule,
];
