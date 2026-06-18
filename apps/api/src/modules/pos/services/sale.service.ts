import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
import { RedisService } from '@shared/cache/redis.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { StockService } from '@modules/inventory/services/stock.service';
import { PaymentProcessorService } from './payment-processor.service';
import { Prisma, SaleStatus, PaymentStatus, PaymentMethod } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class SaleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly eventEmitter: EventEmitter2,
    private readonly stockService: StockService,
    private readonly paymentProcessor: PaymentProcessorService,
  ) {}

  async findAll(tenantId: string, query: any) {
    const {
      skip = 0,
      take = 20,
      status,
      paymentMethod,
      customerId,
      branchId,
      startDate,
      endDate,
      search,
    } = query;

    const where: any = { tenantId };

    if (status) where.status = status;
    if (paymentMethod) where.paymentMethod = paymentMethod;
    if (customerId) where.customerId = customerId;
    if (branchId) where.branchId = branchId;

    if (startDate || endDate) {
      where.saleDate = {};
      if (startDate) where.saleDate.gte = new Date(startDate);
      if (endDate) where.saleDate.lte = new Date(endDate);
    }

    if (search) {
      where.OR = [
        { invoiceNumber: { contains: search, mode: 'insensitive' } },
        { customer: { firstName: { contains: search, mode: 'insensitive' } } },
        { customer: { lastName: { contains: search, mode: 'insensitive' } } },
        { customer: { companyName: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const [sales, total] = await Promise.all([
      this.prisma.sale.findMany({
        where,
        skip: parseInt(String(skip)),
        take: parseInt(String(take)),
        orderBy: { saleDate: 'desc' },
        include: {
          branch: { select: { id: true, name: true } },
          customer: {
            select: { id: true, firstName: true, lastName: true, companyName: true, phone: true },
          },
          cashier: { select: { id: true, firstName: true, lastName: true } },
          _count: { select: { items: true } },
        },
      }),
      this.prisma.sale.count({ where }),
    ]);

    return {
      data: sales,
      summary: {
        totalSales: total,
        totalRevenue: sales.reduce((sum, s) => sum + Number(s.total), 0),
        totalPaid: sales.reduce((sum, s) => sum + Number(s.amountPaid), 0),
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
    const sale = await this.prisma.sale.findFirst({
      where: { id, tenantId },
      include: {
        branch: true,
        customer: true,
        cashier: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
        createdBy: {
          select: { id: true, firstName: true, lastName: true },
        },
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                sku: true,
                barcode: true,
                unit: { select: { name: true, symbol: true } },
              },
            },
            variant: {
              select: { id: true, name: true },
            },
            batch: {
              select: { id: true, batchNumber: true },
            },
          },
        },
        payments: {
          include: {
            transactions: {
              select: {
                id: true,
                gateway: true,
                gatewayTransactionId: true,
                status: true,
              },
            },
          },
        },
        receipt: true,
        invoice: true,
      },
    });

    if (!sale) {
      throw new NotFoundException('Sale not found.');
    }

    return sale;
  }

  async findByInvoiceNumber(tenantId: string, invoiceNumber: string) {
    const sale = await this.prisma.sale.findFirst({
      where: { tenantId, invoiceNumber },
      include: {
        items: {
          include: {
            product: { select: { name: true, sku: true } },
          },
        },
        customer: true,
      },
    });

    if (!sale) {
      throw new NotFoundException(`Sale with invoice ${invoiceNumber} not found.`);
    }

    return sale;
  }

  async create(tenantId: string, userId: string, branchId: string, dto: any) {
    // Validate items
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('Sale must have at least one item.');
    }

    // Verify products exist and get current prices
    const productIds = dto.items.map((item: any) => item.productId);
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds }, tenantId, deletedAt: null, isActive: true },
      select: {
        id: true,
        name: true,
        sellingPrice: true,
        costPrice: true,
        taxRate: true,
        taxInclusive: true,
        trackInventory: true,
        isService: true,
        unit: { select: { symbol: true } },
      },
    });

    const productMap = new Map(products.map((p) => [p.id, p]));

    // Validate all products found
    for (const item of dto.items) {
      if (!productMap.has(item.productId)) {
        throw new BadRequestException(
          `Product ${item.productId} not found or inactive.`,
        );
      }
    }

    // Calculate totals
    let subtotal = 0;
    let taxAmount = 0;

    const saleItems = dto.items.map((item: any) => {
      const product = productMap.get(item.productId)!;
      const unitPrice = item.unitPrice || Number(product.sellingPrice);
      const quantity = Number(item.quantity);
      const itemDiscount = Number(item.discount || 0);
      const itemTotal = unitPrice * quantity - itemDiscount;
      const taxRate = item.taxRate ?? Number(product.taxRate ?? 0);
      const itemTax = product.taxInclusive
        ? itemTotal - itemTotal / (1 + taxRate / 100)
        : itemTotal * (taxRate / 100);

      subtotal += itemTotal;
      taxAmount += itemTax;

      return {
        productId: item.productId,
        variantId: item.variantId || null,
        batchId: item.batchId || null,
        quantity,
        unitPrice,
        discount: itemDiscount,
        taxRate,
        taxAmount: itemTax,
        total: itemTotal,
        costPrice: Number(product.costPrice),
        notes: item.notes || null,
      };
    });

    // Apply sale-level discount
    let discountAmount = 0;
    if (dto.discountType && dto.discountValue) {
      if (dto.discountType === 'percentage') {
        discountAmount = subtotal * (Number(dto.discountValue) / 100);
      } else if (dto.discountType === 'fixed') {
        discountAmount = Number(dto.discountValue);
      }
    }

    const total = subtotal - discountAmount + taxAmount;

    // Generate invoice number
    const invoiceNumber = await this.generateInvoiceNumber(tenantId);

    // Create sale
    const sale = await this.prisma.sale.create({
      data: {
        tenantId,
        branchId,
        customerId: dto.customerId || null,
        cashRegisterId: dto.cashRegisterId || null,
        cashierId: userId,
        createdById: userId,
        invoiceNumber,
        subtotal,
        discountType: dto.discountType || null,
        discountValue: Number(dto.discountValue || 0),
        discountAmount,
        taxAmount,
        total,
        amountPaid: 0,
        changeGiven: 0,
        balanceDue: total,
        paymentMethod: dto.paymentMethod || PaymentMethod.CASH,
        paymentStatus: PaymentStatus.PENDING,
        status: SaleStatus.PENDING,
        notes: dto.notes || null,
      },
    });

    // Create sale items
    for (const item of saleItems) {
      await this.prisma.saleItem.create({
        data: {
          saleId: sale.id,
          ...item,
        },
      });
    }

    // Process payment immediately if amount provided
    if (dto.amountPaid && dto.amountPaid >= total) {
      await this.processPayment(tenantId, userId, sale.id, {
        method: dto.paymentMethod || PaymentMethod.CASH,
        amount: dto.amountPaid,
        reference: dto.paymentReference,
        phoneNumber: dto.phoneNumber,
      });
    }

    // Generate receipt
    await this.prisma.receipt.create({
      data: {
        saleId: sale.id,
        receiptNo: `RCP-${invoiceNumber.replace('INV-', '')}`,
        content: {},
      },
    });

    // Emit event
    this.eventEmitter.emit('sale.created', {
      tenantId,
      saleId: sale.id,
      invoiceNumber,
      total,
      branchId,
      userId,
    });

    // Invalidate cache
    await this.redis.delByPattern(`sales:${tenantId}:*`);

    return this.findById(tenantId, sale.id);
  }

  async update(tenantId: string, id: string, dto: any) {
    const sale = await this.findById(tenantId, id);

    if (sale.status !== SaleStatus.PENDING) {
      throw new BadRequestException('Only pending sales can be updated.');
    }

    // Update sale
    const updated = await this.prisma.sale.update({
      where: { id },
      data: {
        ...(dto.customerId !== undefined && { customerId: dto.customerId }),
        ...(dto.notes !== undefined && { notes: dto.notes }),
      },
    });

    // If items changed, recalculate
    if (dto.items) {
      // Delete existing items
      await this.prisma.saleItem.deleteMany({ where: { saleId: id } });

      // Recalculate with new items
      let subtotal = 0;
      for (const item of dto.items) {
        const itemTotal = Number(item.unitPrice) * Number(item.quantity);
        subtotal += itemTotal;

        await this.prisma.saleItem.create({
          data: {
            saleId: id,
            productId: item.productId,
            variantId: item.variantId || null,
            quantity: Number(item.quantity),
            unitPrice: Number(item.unitPrice),
            discount: Number(item.discount || 0),
            total: itemTotal,
          },
        });
      }

      const total = subtotal - Number(sale.discountAmount) + Number(sale.taxAmount);

      await this.prisma.sale.update({
        where: { id },
        data: { subtotal, total, balanceDue: total - Number(sale.amountPaid) },
      });
    }

    await this.redis.del(`sale:${id}`);

    return this.findById(tenantId, id);
  }

  async void(tenantId: string, userId: string, id: string, reason: string) {
    const sale = await this.findById(tenantId, id);

    if (sale.status === SaleStatus.VOIDED) {
      throw new BadRequestException('Sale is already voided.');
    }

    if (sale.status === SaleStatus.REFUNDED) {
      throw new BadRequestException('Cannot void a refunded sale.');
    }

    // Reverse stock movements
    if (sale.status === SaleStatus.COMPLETED) {
      for (const item of sale.items) {
        const product = await this.prisma.product.findUnique({
          where: { id: item.productId },
          select: { trackInventory: true, isService: true },
        });

        if (product?.trackInventory && !product?.isService) {
          await this.stockService.createMovement(tenantId, userId, {
            productId: item.productId,
            warehouseId: sale.branchId, // Use branch as default warehouse
            type: 'RETURN',
            quantity: Number(item.quantity),
            notes: `Void sale ${sale.invoiceNumber}: ${reason}`,
            referenceId: sale.id,
            referenceType: 'SALE_VOID',
          });
        }
      }
    }

    // Update sale status
    await this.prisma.sale.update({
      where: { id },
      data: {
        status: SaleStatus.VOIDED,
        notes: sale.notes
          ? `${sale.notes}\nVOIDED: ${reason}`
          : `VOIDED: ${reason}`,
      },
    });

    // Process refund if payment was received
    if (Number(sale.amountPaid) > 0) {
      await this.prisma.payment.create({
        data: {
          tenantId,
          saleId: id,
          paymentNumber: `REF-${sale.invoiceNumber}`,
          amount: -Number(sale.amountPaid),
          currency: 'KES',
          method: sale.paymentMethod,
          status: PaymentStatus.COMPLETED,
          notes: `Refund for voided sale: ${reason}`,
        },
      });
    }

    this.eventEmitter.emit('sale.voided', {
      tenantId,
      saleId: id,
      invoiceNumber: sale.invoiceNumber,
      reason,
      userId,
    });

    await this.redis.del(`sale:${id}`);
    await this.redis.delByPattern(`sales:${tenantId}:*`);

    return this.findById(tenantId, id);
  }

  async refund(tenantId: string, userId: string, id: string, dto: any) {
    const sale = await this.findById(tenantId, id);

    if (sale.status === SaleStatus.VOIDED) {
      throw new BadRequestException('Cannot refund a voided sale.');
    }

    if (sale.status === SaleStatus.REFUNDED) {
      throw new BadRequestException('Sale is already fully refunded.');
    }

    // Refund specific items or full amount
    const refundAmount = dto.refundAmount || Number(sale.total);
    const refundItems = dto.itemIds || sale.items.map((i) => i.id);

    // Reverse stock for refunded items
    for (const item of sale.items) {
      if (refundItems.includes(item.id)) {
        const product = await this.prisma.product.findUnique({
          where: { id: item.productId },
          select: { trackInventory: true, isService: true },
        });

        if (product?.trackInventory && !product?.isService) {
          await this.stockService.createMovement(tenantId, userId, {
            productId: item.productId,
            warehouseId: sale.branchId,
            type: 'RETURN',
            quantity: Number(item.quantity),
            notes: `Refund sale ${sale.invoiceNumber}: ${dto.reason}`,
            referenceId: sale.id,
            referenceType: 'SALE_REFUND',
          });
        }
      }
    }

    // Create refund payment
    await this.prisma.payment.create({
      data: {
        tenantId,
        saleId: id,
        paymentNumber: `REF-${sale.invoiceNumber}-${Date.now()}`,
        amount: -refundAmount,
        currency: 'KES',
        method: sale.paymentMethod,
        status: PaymentStatus.COMPLETED,
        notes: `Refund: ${dto.reason}`,
      },
    });

    // Update sale status
    const newStatus =
      refundAmount >= Number(sale.total)
        ? SaleStatus.REFUNDED
        : SaleStatus.PARTIALLY_REFUNDED;

    await this.prisma.sale.update({
      where: { id },
      data: {
        status: newStatus,
        balanceDue: Number(sale.total) - refundAmount,
        notes: sale.notes
          ? `${sale.notes}\nREFUNDED: ${dto.reason}`
          : `REFUNDED: ${dto.reason}`,
      },
    });

    this.eventEmitter.emit('sale.refunded', {
      tenantId,
      saleId: id,
      amount: refundAmount,
      reason: dto.reason,
    });

    await this.redis.del(`sale:${id}`);
    await this.redis.delByPattern(`sales:${tenantId}:*`);

    return this.findById(tenantId, id);
  }

  async applyDiscount(tenantId: string, id: string, dto: any) {
    const sale = await this.findById(tenantId, id);

    if (sale.status !== SaleStatus.PENDING) {
      throw new BadRequestException('Can only apply discount to pending sales.');
    }

    let discountAmount = 0;
    if (dto.discountType === 'percentage') {
      discountAmount = Number(sale.subtotal) * (Number(dto.discountValue) / 100);
    } else if (dto.discountType === 'fixed') {
      discountAmount = Number(dto.discountValue);
    }

    if (discountAmount > Number(sale.subtotal)) {
      throw new BadRequestException('Discount cannot exceed subtotal.');
    }

    const newTotal = Number(sale.subtotal) - discountAmount + Number(sale.taxAmount);

    await this.prisma.sale.update({
      where: { id },
      data: {
        discountType: dto.discountType,
        discountValue: Number(dto.discountValue),
        discountAmount,
        total: newTotal,
        balanceDue: newTotal - Number(sale.amountPaid),
      },
    });

    await this.redis.del(`sale:${id}`);

    return this.findById(tenantId, id);
  }

  async processPayment(tenantId: string, userId: string, id: string, paymentDto: any) {
    const sale = await this.findById(tenantId, id);

    if (sale.status === SaleStatus.VOIDED || sale.status === SaleStatus.REFUNDED) {
      throw new BadRequestException('Cannot process payment for voided or refunded sale.');
    }

    const { method, amount, reference, phoneNumber } = paymentDto;
    const payAmount = amount || Number(sale.balanceDue);

    if (payAmount <= 0) {
      throw new BadRequestException('Payment amount must be greater than 0.');
    }

    // Create payment record
    const payment = await this.prisma.payment.create({
      data: {
        tenantId,
        saleId: id,
        paymentNumber: `PAY-${sale.invoiceNumber}-${Date.now()}`,
        amount: payAmount,
        currency: 'KES',
        method: method || PaymentMethod.CASH,
        status: PaymentStatus.PROCESSING,
        reference: reference || null,
        notes: null,
      },
    });

    // Process via payment gateway if not cash
    if (method === PaymentMethod.MPESA) {
      const result = await this.paymentProcessor.processMpesaPayment({
        phoneNumber: phoneNumber || '254700000000',
        amount: payAmount,
        accountReference: sale.invoiceNumber,
        transactionDesc: `Payment for ${sale.invoiceNumber}`,
      });

      // Update transaction
      await this.prisma.transaction.create({
        data: {
          tenantId,
          paymentId: payment.id,
          gateway: 'MPESA',
          gatewayTransactionId: result.CheckoutRequestID || result.MerchantRequestID,
          checkoutRequestId: result.CheckoutRequestID,
          merchantRequestId: result.MerchantRequestID,
          amount: payAmount,
          currency: 'KES',
          phoneNumber: phoneNumber || null,
          accountReference: sale.invoiceNumber,
          transactionDescription: `Payment for ${sale.invoiceNumber}`,
          status: 'PROCESSING',
          rawRequest: result,
        },
      });

      return {
        payment,
        gatewayResponse: result,
        message: 'Payment request sent to M-Pesa. Waiting for confirmation.',
      };
    }

    // For cash payments, complete immediately
    if (method === PaymentMethod.CASH) {
      return this.completePayment(tenantId, id, payment.id, payAmount);
    }

    return { payment, message: 'Payment processing.' };
  }

  async completePayment(tenantId: string, saleId: string, paymentId: string, amount: number) {
    const sale = await this.prisma.sale.findUnique({ where: { id: saleId } });
    if (!sale) throw new NotFoundException('Sale not found.');

    const newAmountPaid = Number(sale.amountPaid) + amount;
    const newBalanceDue = Number(sale.total) - newAmountPaid;
    const change = amount > newBalanceDue + Number(sale.amountPaid) 
      ? newAmountPaid - Number(sale.total) 
      : 0;

    const paymentStatus =
      newBalanceDue <= 0 ? PaymentStatus.COMPLETED : PaymentStatus.PARTIALLY_REFUNDED;

    const saleStatus =
      paymentStatus === PaymentStatus.COMPLETED ? SaleStatus.COMPLETED : SaleStatus.PENDING;

    // Update sale
    await this.prisma.sale.update({
      where: { id: saleId },
      data: {
        amountPaid: newAmountPaid,
        changeGiven: change,
        balanceDue: Math.max(0, newBalanceDue),
        paymentStatus,
        status: saleStatus,
      },
    });

    // Update payment
    await this.prisma.payment.update({
      where: { id: paymentId },
      data: { status: PaymentStatus.COMPLETED },
    });

    // Deduct stock for completed sales
    if (saleStatus === SaleStatus.COMPLETED) {
      const items = await this.prisma.saleItem.findMany({
        where: { saleId },
        include: { product: { select: { trackInventory: true, isService: true } } },
      });

      const warehouse = await this.prisma.warehouse.findFirst({
        where: { branchId: sale.branchId, isDefault: true },
      });

      if (warehouse) {
        for (const item of items) {
          if (item.product?.trackInventory && !item.product?.isService) {
            try {
              await this.stockService.createMovement(tenantId, sale.cashierId, {
                productId: item.productId,
                warehouseId: warehouse.id,
                type: 'SALE',
                quantity: Number(item.quantity),
                unitCost: Number(item.costPrice || 0),
                notes: `Sale ${sale.invoiceNumber}`,
                referenceId: sale.id,
                referenceType: 'SALE',
              });
            } catch (error) {
              // Stock deduction failed - log but don't fail the payment
              console.error(`Failed to deduct stock for product ${item.productId}:`, error);
            }
          }
        }
      }
    }

    // Update loyalty points if customer exists
    if (sale.customerId && paymentStatus === PaymentStatus.COMPLETED) {
      await this.updateLoyaltyPoints(tenantId, sale.customerId, Number(sale.total));
    }

    // Generate invoice if completed
    if (saleStatus === SaleStatus.COMPLETED) {
      await this.prisma.invoice.create({
        data: {
          tenantId,
          customerId: sale.customerId || undefined,
          saleId,
          invoiceNumber: sale.invoiceNumber,
          issueDate: new Date(),
          dueDate: new Date(),
          subtotal: sale.subtotal,
          discountAmount: sale.discountAmount,
          taxAmount: sale.taxAmount,
          total: sale.total,
          status: 'PAID',
        },
      });
    }

    // Emit event
    this.eventEmitter.emit('sale.completed', {
      tenantId,
      saleId,
      invoiceNumber: sale.invoiceNumber,
      total: sale.total,
      paymentMethod: sale.paymentMethod,
    });

    await this.redis.del(`sale:${saleId}`);
    await this.redis.delByPattern(`sales:${tenantId}:*`);

    return this.findById(tenantId, saleId);
  }

  private async updateLoyaltyPoints(tenantId: string, customerId: string, amount: number) {
    const program = await this.prisma.loyaltyProgram.findFirst({
      where: { tenantId, isActive: true },
    });

    if (!program) return;

    const pointsEarned = Math.floor(
      (amount / Number(program.amountUnit)) * Number(program.pointsPerAmount),
    );

    if (pointsEarned > 0) {
      await this.prisma.customer.update({
        where: { id: customerId },
        data: { loyaltyPoints: { increment: pointsEarned } },
      });

      await this.prisma.loyaltyTransaction.create({
        data: {
          tenantId,
          customerId,
          type: 'EARN',
          points: pointsEarned,
          description: `Points earned from purchase`,
        },
      });
    }
  }

  private async generateInvoiceNumber(tenantId: string): Promise<string> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { slug: true },
    });

    const prefix = tenant?.slug?.substring(0, 4).toUpperCase() || 'INV';
    const today = new Date().toISOString().split('T')[0].replace(/-/g, '');
    const count = await this.prisma.sale.count({
      where: { tenantId, createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } },
    });

    return `${prefix}-${today}-${String(count + 1).padStart(4, '0')}`;
  }
}