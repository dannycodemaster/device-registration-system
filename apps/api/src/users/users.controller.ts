import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Post,
  ValidationPipe,
} from '@nestjs/common';
import { LoginUserDto, RegisterUserDto } from './users.dto.js';
import { UsersService } from './users.service.js';

@Controller('users')
export class UsersController {
  constructor(
    @Inject(UsersService)
    private readonly users: UsersService,
  ) {}

  @Get()
  list() {
    return this.users.list();
  }

  @Delete(':id')
  deleteUser(@Param('id') id: string) {
    return this.users.deleteUser(id);
  }

  @Post('register')
  register(
    @Body(new ValidationPipe({ expectedType: RegisterUserDto }))
    input: RegisterUserDto,
  ) {
    return this.users.register(input);
  }

  @Post('login')
  login(
    @Body(new ValidationPipe({ expectedType: LoginUserDto }))
    input: LoginUserDto,
  ) {
    return this.users.authenticate(input.email, input.password);
  }
}
