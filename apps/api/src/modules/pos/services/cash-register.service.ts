import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
import { RedisService } from '@shared/cache/redis.service';

@Injectable()
export class CashRegisterService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async findAll(tenantId: string, branchId: string) {
    return this.prisma.cashRegister.findMany({
      where: { branchId },
      orderBy: { createdAt: 'desc' },
      include: {
        openedBy: { select: { firstName: true, lastName: true } },
        closedBy: { select: { firstName: true, lastName: true } },
      },
    });
  }

  async getActive(tenantId: string, branchId: string) {
    return this.prisma.cashRegister.findMany({
      where: { branchId, status: 'OPEN' },
      include: {
        openedBy: { select: { firstName: true, lastName: true } },
        _count: { select: { sales: true } },
      },
    });
  }

  async open(tenantId: string, userId: string, branchId: string, dto: any) {
    // Check if user already has an open register
    const existingOpen = await this.prisma.cashRegister.findFirst({
      where: {
        branchId,
        status: 'OPEN',
        openedById: userId,
      },
    });

    if (existingOpen) {
      throw new BadRequestException(
        'You already have an open cash register. Please close it first.',
      );
    }

    const register = await this.prisma.cashRegister.create({
      data: {
        branchId,
        name: dto.name,
        code: dto.code || `REG-${Date.now()}`,
        status: 'OPEN',
        openedById: userId,
        openingBalance: dto.openingBalance || 0,
        openedAt: new Date(),
      },
    });

    return register;
  }

  async close(tenantId: string, userId: string, id: string, dto: any) {
    const register = await this.prisma.cashRegister.findUnique({
      where: { id },
      include: {
        sales: {
          where: { status: 'COMPLETED' },
          select: {
            total: true,
            amountPaid: true,
            paymentMethod: true,
          },
        },
      },
    });

    if (!register) {
      throw new NotFoundException('Cash register not found.');
    }

    if (register.status === 'CLOSED') {
      throw new BadRequestException('Cash register is already closed.');
    }

    // Calculate totals
    const totalSales = register.sales.reduce((sum, s) => sum + Number(s.total), 0);
    const cashSales = register.sales
      .filter((s) => s.paymentMethod === 'CASH')
      .reduce((sum, s) => sum + Number(s.amountPaid), 0);

    const expectedCash = Number(register.openingBalance) + cashSales;
    const actualCash = dto.actualCash || 0;
    const variance = actualCash - expectedCash;

    const updated = await this.prisma.cashRegister.update({
      where: { id },
      data: {
        status: 'CLOSED',
        closedById: userId,
        closingBalance: actualCash,
        cashIn: cashSales,
        expectedCash,
        actualCash,
        variance,
        closedAt: new Date(),
      },
    });

    return {
      ...updated,
      summary: {
        totalSales,
        cashSales,
        openingBalance: Number(register.openingBalance),
        expectedCash,
        actualCash,
        variance,
      },
    };
  }

  async getSummary(tenantId: string, id: string) {
    const register = await this.prisma.cashRegister.findUnique({
      where: { id },
      include: {
        sales: {
          where: { status: 'COMPLETED' },
          select: {
            id: true,
            invoiceNumber: true,
            total: true,
            amountPaid: true,
            paymentMethod: true,
            saleDate: true,
          },
        },
        openedBy: { select: { firstName: true, lastName: true } },
        closedBy: { select: { firstName: true, lastName: true } },
      },
    });

    if (!register) throw new NotFoundException('Cash register not found.');

    const paymentMethodSummary = register.sales.reduce(
      (acc, sale) => {
        const method = sale.paymentMethod;
        if (!acc[method]) acc[method] = { count: 0, total: 0 };
        acc[method].count++;
        acc[method].total += Number(sale.total);
        return acc;
      },
      {} as Record<string, { count: number; total: number }>,
    );

    return {
      register: {
        id: register.id,
        name: register.name,
        status: register.status,
        openedAt: register.openedAt,
        closedAt: register.closedAt,
        openedBy: register.openedBy,
        closedBy: register.closedBy,
      },
      summary: {
        openingBalance: Number(register.openingBalance),
        closingBalance: Number(register.closingBalance || 0),
        expectedCash: Number(register.expectedCash || 0),
        actualCash: Number(register.actualCash || 0),
        variance: Number(register.variance || 0),
        totalSales: register.sales.length,
        totalRevenue: register.sales.reduce((sum, s) => sum + Number(s.total), 0),
      },
      paymentMethods: paymentMethodSummary,
      recentSales: register.sales.slice(0, 20),
    };
  }
}