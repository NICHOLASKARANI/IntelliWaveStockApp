import { Injectable, NotFoundException, BadRequestException } from "@nestjs/common";
import { PrismaService } from "@shared/database/prisma.service";
import { RedisService } from "@shared/cache/redis.service";
import { EventEmitter2 } from "@nestjs/event-emitter";

@Injectable()
export class InvoiceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async findAll(tenantId: string, query: any) {
    const { skip = 0, take = 20 } = query || {};
    const where: any = { tenantId };
    const [invoices, total] = await Promise.all([
      this.prisma.invoice.findMany({ where, skip: parseInt(String(skip)), take: parseInt(String(take)), orderBy: { createdAt: "desc" } }),
      this.prisma.invoice.count({ where }),
    ]);
    return { data: invoices, pagination: { page: Math.floor(skip / take) + 1, limit: take, total, totalPages: Math.ceil(total / take) } };
  }

  async findById(tenantId: string, id: string) {
    const invoice = await this.prisma.invoice.findFirst({ where: { id, tenantId } });
    if (!invoice) throw new NotFoundException("Invoice not found.");
    return invoice;
  }

  async create(tenantId: string, userId: string, dto: any) {
    const customer = await this.prisma.customer.findFirst({ where: { id: dto.customerId, tenantId } });
    if (!customer) throw new BadRequestException("Customer not found.");
    
    const invoiceNumber = `INV-${Date.now()}`;
    const total = dto.items?.reduce((sum: number, item: any) => sum + (item.quantity * item.unitPrice), 0) || 0;
    
    const invoice = await this.prisma.invoice.create({
      data: { tenantId, customerId: dto.customerId, invoiceNumber, dueDate: new Date(dto.dueDate), subtotal: total, total, balanceDue: total, status: "DRAFT" },
    });
    return invoice;
  }
}
