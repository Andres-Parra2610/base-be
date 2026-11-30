import { Global, Module } from '@nestjs/common';
import { databaseProviders } from './data-source';

@Global()
@Module({
  providers: [...databaseProviders],
  exports: [...databaseProviders],
})
export class DatabaseModule {}
