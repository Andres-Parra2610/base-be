import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { QueryDto } from '@/src/shared/infrastructure/http/query.dto';
import { CreateUserUseCase } from '../../application/create-user.use-case';
import { UpdateUserUseCase } from '../../application/update-user.use-case';
import { DeleteUserUseCase } from '../../application/delete-user.use-case';
import { FindUserByIdUseCase } from '../../application/find-user-by-id.use-case';
import { FindUsersUseCase } from '../../application/find-users.use-case';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

@Controller('user')
export class UserController {
  constructor(
    private readonly createUser: CreateUserUseCase,
    private readonly updateUser: UpdateUserUseCase,
    private readonly deleteUser: DeleteUserUseCase,
    private readonly findUserById: FindUserByIdUseCase,
    private readonly findUsers: FindUsersUseCase,
  ) {}

  @Post()
  create(@Body() body: CreateUserDto) {
    return this.createUser.execute(body);
  }

  @Get()
  findAll(@Query() query: QueryDto) {
    return this.findUsers.execute(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.findUserById.execute(id);
  }

  @Put(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateUserDto) {
    return this.updateUser.execute(id, body);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.deleteUser.execute(id);
  }
}
