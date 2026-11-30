import { Module } from '@nestjs/common';
import { ClsModule } from 'nestjs-cls';
import { APP_MODULES } from './modules';

@Module({
  imports: [
    ...APP_MODULES,
    // Request-scoped context (current user, etc.) without request-scoped providers
    ClsModule.forRoot({ global: true, middleware: { mount: true } }),
  ],
})
export class AppModule {}
