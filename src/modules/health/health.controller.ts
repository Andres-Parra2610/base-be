import { Controller, Get, HttpCode } from '@nestjs/common';
import { Public } from '@/src/core/decorators/public.decorator';

@Public()
@Controller('healthcheck')
export class HealthCheckController {
  @Get()
  @HttpCode(200)
  check() {
    return {
      status: 'ok',
    };
  }
}
