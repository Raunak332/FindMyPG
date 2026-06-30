import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RolesGuard } from '../common/auth/roles.guard';
import { ReferenceService } from './reference.service';

@ApiTags('reference')
@Controller()
@UseGuards(RolesGuard)
export class ReferenceController {
  constructor(private readonly referenceService: ReferenceService) {}

  @Get('v1/cities')
  @ApiOperation({ summary: 'List active cities' })
  listCities() {
    return this.referenceService.listCities();
  }

  @Get('v1/amenities')
  @ApiOperation({ summary: 'List active amenities' })
  listAmenities() {
    return this.referenceService.listAmenities();
  }
}
