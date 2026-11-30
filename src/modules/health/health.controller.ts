import { Controller, Get } from '@nestjs/common';
import { Public } from '@/src/shared/infrastructure/http/public.decorator';

@Public()
@Controller('healthcheck')
export class HealthController {
  @Get()
  check() {
    return { status: 'ok' };
  }
}
