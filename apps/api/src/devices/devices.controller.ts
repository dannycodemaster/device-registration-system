import {
  Body,
  Controller,
  Get,
  Inject,
  Post,
  ValidationPipe,
} from '@nestjs/common';
import { CreateDeviceDto } from './devices.dto.js';
import { DevicesService } from './devices.service.js';

@Controller('devices')
export class DevicesController {
  constructor(
    @Inject(DevicesService)
    private readonly devices: DevicesService,
  ) {}

  @Get()
  list() {
    return this.devices.list();
  }

  @Post()
  register(
    @Body(new ValidationPipe({ expectedType: CreateDeviceDto }))
    input: CreateDeviceDto,
  ) {
    return this.devices.register(input);
  }
}
