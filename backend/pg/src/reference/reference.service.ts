import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module';

@Injectable()
export class ReferenceService {
  constructor(private readonly prisma: PrismaService) {}

  async listCities() {
    const rows = await this.prisma.city.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return {
      content: rows.map((row) => ({
        cityId: row.cityId,
        name: row.name,
        slug: row.slug,
      })),
    };
  }

  async listAmenities() {
    const rows = await this.prisma.amenity.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return {
      content: rows.map((row) => ({
        amenityId: row.amenityId,
        name: row.name,
        slug: row.slug,
      })),
    };
  }
}
