import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
import { RedisService } from '@shared/cache/redis.service';
import { TenantService } from '@modules/tenant/tenant.service';
import { OrganizationType, CurrencyCode } from '@prisma/client';

@Injectable()
export class OrganizationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly tenantService: TenantService,
  ) {}

  async findAll(tenantId: string, params: { skip?: number; take?: number }) {
    const { skip = 0, take = 20 } = params;

    const [organizations, total] = await Promise.all([
      this.prisma.organization.findMany({
        where: { tenantId, deletedAt: null },
        skip,
        take,
        include: {
          _count: {
            select: {
              branches: true,
              users: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.organization.count({
        where: { tenantId, deletedAt: null },
      }),
    ]);

    return {
      data: organizations,
      pagination: {
        page: Math.floor(skip / take) + 1,
        limit: take,
        total,
        totalPages: Math.ceil(total / take),
      },
    };
  }

  async findById(tenantId: string, id: string) {
    const organization = await this.prisma.organization.findFirst({
      where: { id, tenantId, deletedAt: null },
      include: {
        branches: {
          where: { deletedAt: null },
          include: {
            _count: {
              select: {
                users: true,
              },
            },
          },
        },
        _count: {
          select: {
            users: true,
          },
        },
      },
    });

    if (!organization) {
      throw new NotFoundException('Organization not found.');
    }

    return organization;
  }

  async create(tenantId: string, data: any) {
    // Check branch limit
    const withinLimit = await this.tenantService.checkBranchLimit(tenantId);
    if (!withinLimit) {
      throw new BadRequestException(
        'You have reached the maximum number of organizations for your plan. Please upgrade to add more.',
      );
    }

    const organization = await this.prisma.organization.create({
      data: {
        tenantId,
        name: data.name,
        legalName: data.legalName,
        type: data.type || OrganizationType.OTHER,
        taxId: data.taxId,
        registrationNumber: data.registrationNumber,
        email: data.email,
        phone: data.phone,
        address: data.address,
        city: data.city,
        state: data.state,
        country: data.country || 'KE',
        postalCode: data.postalCode,
        currency: (data.currency as CurrencyCode) || CurrencyCode.KES,
        timezone: data.timezone || 'Africa/Nairobi',
        fiscalYearStart: data.fiscalYearStart,
        settings: data.settings || {},
      },
    });

    // Create default branch
    await this.prisma.branch.create({
      data: {
        organizationId: organization.id,
        name: 'Main Branch',
        code: 'MAIN',
        city: data.city,
        country: data.country || 'KE',
        isHeadquarters: true,
      },
    });

    // Invalidate cache
    await this.redis.delByPattern(`org:${tenantId}:*`);

    return organization;
  }

  async update(tenantId: string, id: string, data: any) {
    const organization = await this.findById(tenantId, id);

    return this.prisma.organization.update({
      where: { id },
      data: {
        ...(data.name && { name: data.name }),
        ...(data.legalName !== undefined && { legalName: data.legalName }),
        ...(data.type && { type: data.type }),
        ...(data.taxId !== undefined && { taxId: data.taxId }),
        ...(data.registrationNumber !== undefined && { registrationNumber: data.registrationNumber }),
        ...(data.email !== undefined && { email: data.email }),
        ...(data.phone !== undefined && { phone: data.phone }),
        ...(data.address !== undefined && { address: data.address }),
        ...(data.city !== undefined && { city: data.city }),
        ...(data.state !== undefined && { state: data.state }),
        ...(data.country && { country: data.country }),
        ...(data.postalCode !== undefined && { postalCode: data.postalCode }),
        ...(data.currency && { currency: data.currency }),
        ...(data.timezone && { timezone: data.timezone }),
        ...(data.fiscalYearStart !== undefined && { fiscalYearStart: data.fiscalYearStart }),
        ...(data.settings && { settings: { ...organization.settings, ...data.settings } }),
      },
    });
  }

  async delete(tenantId: string, id: string) {
    await this.findById(tenantId, id);

    // Check if it's the default organization
    const organization = await this.prisma.organization.findFirst({
      where: { id, tenantId },
    });

    if (organization?.isDefault) {
      throw new BadRequestException('Cannot delete the default organization.');
    }

    await this.prisma.organization.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    await this.redis.delByPattern(`org:${tenantId}:*`);
  }
}