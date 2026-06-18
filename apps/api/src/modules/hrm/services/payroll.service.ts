import {
  Injectable, NotFoundException, BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
import { RedisService } from '@shared/cache/redis.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PayrollStatus } from '@prisma/client';

@Injectable()
export class PayrollService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async findAll(tenantId: string, query: any) {
    const { skip = 0, take = 20, period, status } = query;

    const where: any = { tenantId };
    if (period) where.period = period;
    if (status) where.status = status;

    const [payrolls, total] = await Promise.all([
      this.prisma.payroll.findMany({
        where,
        skip: parseInt(String(skip)),
        take: parseInt(String(take)),
        orderBy: { period: 'desc' },
        include: {
          employee: {
            select: {
              id: true,
              employeeNumber: true,
              firstName: true,
              lastName: true,
              department: { select: { name: true } },
            },
          },
        },
      }),
      this.prisma.payroll.count({ where }),
    ]);

    return {
      data: payrolls,
      summary: {
        totalGross: payrolls.reduce((sum, p) => sum + Number(p.basicSalary) + Number(p.allowances) + Number(p.overtimePay) + Number(p.bonus), 0),
        totalDeductions: payrolls.reduce((sum, p) => sum + Number(p.deductions) + Number(p.taxAmount) + Number(p.nssfAmount) + Number(p.nhifAmount), 0),
        totalNetPay: payrolls.reduce((sum, p) => sum + Number(p.netPay), 0),
        totalEmployees: payrolls.length,
      },
      pagination: {
        page: Math.floor(parseInt(String(skip)) / parseInt(String(take))) + 1,
        limit: parseInt(String(take)),
        total,
        totalPages: Math.ceil(total / parseInt(String(take))),
      },
    };
  }

  async findById(tenantId: string, id: string) {
    const payroll = await this.prisma.payroll.findFirst({
      where: { id, tenantId },
      include: {
        employee: {
          include: {
            department: { select: { name: true } },
          },
        },
      },
    });

    if (!payroll) throw new NotFoundException('Payroll record not found.');
    return payroll;
  }

  async generate(tenantId: string, userId: string, dto: any) {
    // Check if payroll already exists for period
    const existing = await this.prisma.payroll.findFirst({
      where: { tenantId, period: dto.period, employeeId: dto.departmentId ? undefined : undefined },
    });

    if (existing && !dto.departmentId) {
      throw new BadRequestException(`Payroll for period ${dto.period} already exists.`);
    }

    const employeeWhere: any = {
      tenantId,
      deletedAt: null,
      employmentStatus: 'ACTIVE',
    };

    if (dto.departmentId) {
      employeeWhere.departmentId = dto.departmentId;
    }

    const employees = await this.prisma.employee.findMany({
      where: employeeWhere,
      include: {
        department: { select: { name: true } },
        attendance: {
          where: {
            date: {
              gte: new Date(`${dto.period}-01`),
              lte: new Date(`${dto.period}-31`),
            },
          },
        },
        leaves: {
          where: {
            startDate: { lte: new Date(`${dto.period}-31`) },
            endDate: { gte: new Date(`${dto.period}-01`) },
            status: 'APPROVED',
          },
        },
      },
    });

    if (employees.length === 0) {
      throw new BadRequestException('No active employees found for payroll generation.');
    }

    const payrollRecords = [];
    const taxRates = await this.prisma.taxRate.findMany({ where: { tenantId } });
    const defaultTaxRate = taxRates.find((t) => t.isDefault) || taxRates[0];

    for (const emp of employees) {
      const basicSalary = Number(emp.salary || 0);
      const workingDays = 22; // Standard working days
      const daysPresent = emp.attendance.filter((a) => a.status === 'PRESENT').length;
      const daysAbsent = emp.attendance.filter((a) => a.status === 'ABSENT').length;
      const overtimeHours = emp.attendance.reduce((sum, a) => sum + Number(a.overtime || 0), 0);

      // Calculate daily rate
      const dailyRate = basicSalary / workingDays;

      // Calculate overtime
      const hourlyRate = dailyRate / 8;
      const overtimePay = overtimeHours * hourlyRate * 1.5;

      // Calculate deductions for absences
      const absenceDeduction = daysAbsent * dailyRate;

      // Calculate tax
      const taxableIncome = basicSalary + overtimePay;
      const taxAmount = defaultTaxRate
        ? taxableIncome * (Number(defaultTaxRate.rate) / 100)
        : 0;

      // Calculate statutory deductions
      const nssfAmount = Math.min(basicSalary * 0.06, 2160); // 6% capped at 2,160
      const nhifAmount = this.calculateNHIF(basicSalary);

      // Calculate net pay
      const allowances = 0; // Can be configured
      const bonus = 0; // Can be configured
      const grossPay = basicSalary + allowances + overtimePay + bonus;
      const totalDeductions = absenceDeduction + taxAmount + nssfAmount + nhifAmount;
      const netPay = grossPay - totalDeductions;

      const payroll = await this.prisma.payroll.create({
        data: {
          tenantId,
          employeeId: emp.id,
          period: dto.period,
          basicSalary,
          allowances,
          deductions: absenceDeduction,
          overtimePay,
          bonus,
          taxAmount,
          nssfAmount,
          nhifAmount,
          netPay,
          status: PayrollStatus.DRAFT,
        },
      });

      payrollRecords.push({
        ...payroll,
        employee: {
          id: emp.id,
          employeeNumber: emp.employeeNumber,
          firstName: emp.firstName,
          lastName: emp.lastName,
          department: emp.department,
        },
        attendance: {
          present: daysPresent,
          absent: daysAbsent,
          overtime: overtimeHours,
        },
      });
    }

    await this.redis.delByPattern(`payroll:${tenantId}:*`);

    return {
      message: `Payroll generated for ${employees.length} employees.`,
      period: dto.period,
      data: payrollRecords,
      summary: {
        totalEmployees: employees.length,
        totalGrossPay: payrollRecords.reduce((sum, p) => sum + Number(p.basicSalary) + Number(p.overtimePay) + Number(p.bonus), 0),
        totalNetPay: payrollRecords.reduce((sum, p) => sum + Number(p.netPay), 0),
        totalTax: payrollRecords.reduce((sum, p) => sum + Number(p.taxAmount), 0),
      },
    };
  }

  async process(tenantId: string, userId: string, id: string, dto: any) {
    const payroll = await this.findById(tenantId, id);

    if (payroll.status !== PayrollStatus.DRAFT && payroll.status !== PayrollStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Only draft or pending payroll can be processed.');
    }

    const updated = await this.prisma.payroll.update({
      where: { id },
      data: {
        status: PayrollStatus.PROCESSED,
        paymentDate: dto.paymentDate ? new Date(dto.paymentDate) : null,
      },
    });

    this.eventEmitter.emit('payroll.processed', {
      tenantId,
      payrollId: id,
      employeeId: payroll.employeeId,
      amount: payroll.netPay,
      period: payroll.period,
    });

    await this.redis.delByPattern(`payroll:${tenantId}:*`);

    return updated;
  }

  async approve(tenantId: string, userId: string, id: string) {
    const payroll = await this.findById(tenantId, id);

    if (payroll.status !== PayrollStatus.PENDING_APPROVAL) {
      throw new BadRequestException('Only pending payroll can be approved.');
    }

    const updated = await this.prisma.payroll.update({
      where: { id },
      data: { status: PayrollStatus.APPROVED },
    });

    this.eventEmitter.emit('payroll.approved', {
      tenantId,
      payrollId: id,
      employeeId: payroll.employeeId,
      period: payroll.period,
    });

    await this.redis.delByPattern(`payroll:${tenantId}:*`);

    return updated;
  }

  async getPayslip(tenantId: string, employeeId: string, period: string) {
    const payroll = await this.prisma.payroll.findFirst({
      where: { tenantId, employeeId, period },
      include: {
        employee: {
          select: {
            employeeNumber: true,
            firstName: true,
            lastName: true,
            department: { select: { name: true } },
            position: true,
            taxPin: true,
            nssfNumber: true,
            nhifNumber: true,
          },
        },
      },
    });

    if (!payroll) throw new NotFoundException('Payslip not found.');

    return {
      payslip: {
        period: payroll.period,
        employee: payroll.employee,
        earnings: {
          basicSalary: Number(payroll.basicSalary),
          allowances: Number(payroll.allowances),
          overtime: Number(payroll.overtimePay),
          bonus: Number(payroll.bonus),
          grossPay: Number(payroll.basicSalary) + Number(payroll.allowances) + Number(payroll.overtimePay) + Number(payroll.bonus),
        },
        deductions: {
          tax: Number(payroll.taxAmount),
          nssf: Number(payroll.nssfAmount),
          nhif: Number(payroll.nhifAmount),
          other: Number(payroll.deductions),
          total: Number(payroll.taxAmount) + Number(payroll.nssfAmount) + Number(payroll.nhifAmount) + Number(payroll.deductions),
        },
        netPay: Number(payroll.netPay),
        status: payroll.status,
        paymentDate: payroll.paymentDate,
      },
    };
  }

  async getReport(tenantId: string, query: any) {
    const { startDate, endDate } = query;

    const where: any = { tenantId, status: { in: ['APPROVED', 'PAID', 'PROCESSED'] } };

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate) where.createdAt.lte = new Date(endDate);
    }

    const payrolls = await this.prisma.payroll.findMany({
      where,
      include: {
        employee: {
          select: {
            firstName: true,
            lastName: true,
            department: { select: { name: true } },
          },
        },
      },
      orderBy: { period: 'asc' },
    });

    // Group by period
    const byPeriod = payrolls.reduce((acc: any, p) => {
      if (!acc[p.period]) acc[p.period] = { period: p.period, count: 0, totalGross: 0, totalNet: 0 };
      acc[p.period].count++;
      acc[p.period].totalGross += Number(p.basicSalary) + Number(p.overtimePay) + Number(p.bonus);
      acc[p.period].totalNet += Number(p.netPay);
      return acc;
    }, {});

    return {
      data: payrolls,
      byPeriod: Object.values(byPeriod),
      summary: {
        totalPeriods: Object.keys(byPeriod).length,
        totalGross: payrolls.reduce((sum, p) => sum + Number(p.basicSalary) + Number(p.overtimePay) + Number(p.bonus), 0),
        totalNet: payrolls.reduce((sum, p) => sum + Number(p.netPay), 0),
        totalTax: payrolls.reduce((sum, p) => sum + Number(p.taxAmount), 0),
      },
    };
  }

  private calculateNHIF(grossPay: number): number {
    // NHIF rates (Kenya)
    if (grossPay <= 5999) return 150;
    if (grossPay <= 7999) return 300;
    if (grossPay <= 11999) return 400;
    if (grossPay <= 14999) return 500;
    if (grossPay <= 19999) return 600;
    if (grossPay <= 24999) return 750;
    if (grossPay <= 29999) return 850;
    if (grossPay <= 34999) return 900;
    if (grossPay <= 39999) return 950;
    if (grossPay <= 44999) return 1000;
    if (grossPay <= 49999) return 1100;
    if (grossPay <= 59999) return 1200;
    if (grossPay <= 69999) return 1300;
    if (grossPay <= 79999) return 1400;
    if (grossPay <= 89999) return 1500;
    if (grossPay <= 99999) return 1600;
    return 1700;
  }
}