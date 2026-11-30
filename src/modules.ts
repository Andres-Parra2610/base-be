import { UserModule } from './modules/user/user.module';
import { LoggerModule } from './core/logger/logger.module';
import { HealthCheckModule } from './modules/healthcheck/healthcheck.module';
import { AuthModule } from './modules/auth/auth.module';
import { RepositoriesModule } from './shared/infrastructure/repositories/repositories.module';
import { TypeOrmTransactionModule } from './shared/infrastructure/transactional/typeorm/typeorm-transaction.module';

export const APP_MODULES = [
  LoggerModule,
  HealthCheckModule,
  UserModule,
  AuthModule,
  RepositoriesModule,
  TypeOrmTransactionModule,
];
