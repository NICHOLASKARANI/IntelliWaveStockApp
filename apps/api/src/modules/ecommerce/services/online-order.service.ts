import {
  Injectable, NotFoundException, BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
import { RedisService } from '@shared/cache/redis.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { StockService } from '@modules/inventory/services/stock.service';
import { PaymentMethod, PaymentStatus } from '@prisma/client';

@Injectable()
export class OnlineOrderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly eventEmitter: EventEmitter2,
    private readonly stockService: StockService,
  ) {}

  async findAll(tenantId: string, query: any) {
    const {
      skip = 0, take = 20, status, storeId, startDate, endDate,
    } = query;

    const where: any = { tenantId };

    if (status) where.status = status;
    if (storeId) where.storeId = storeId;
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate) where.createdAt.lte = new Date(endDate);
    }

    const [orders, total] = await Promise.all([
      this.prisma.onlineOrder.findMany({
        where,
        skip: parseInt(String(skip)),
        take: parseInt(String(take)),
        orderBy: { createdAt: 'desc' },
        include: {
          store: { select: { id: true, name: true, slug: true } },
          customer: {
            select: { id: true, firstName: true, lastName: true, phone: true, email: true },
          },
        },
      }),
      this.prisma.onlineOrder.count({ where }),
    ]);

    return {
      data: orders,
      pagination: {
        page: Math.floor(parseInt(String(skip)) / parseInt(String(take))) + 1,
        limit: parseInt(String(take)),
        total,
        totalPages: Math.ceil(total / parseInt(String(take))),
      },
    };
  }

  async findById(tenantId: string, id: string) {
    const order = await this.prisma.onlineOrder.findFirst({
      where: { id, tenantId },
      include: {
        store: true,
        customer: true,
      },
    });

    if (!order) throw new NotFoundException('Order not found.');
    return order;
  }

  async placePublicOrder(slug: string, body: any) {
    const store = await this.prisma.onlineStore.findFirst({
      where: { slug, isActive: true, isPublished: true },
    });

    if (!store) throw new NotFoundException('Store not found.');

    // Find or create customer
    let customer = null;
    if (body.email || body.phone) {
      customer = await this.prisma.customer.findFirst({
        where: {
          tenantId: store.tenantId,
          OR: [
            ...(body.email ? [{ email: body.email }] : []),
            ...(body.phone ? [{ phone: body.phone }] : []),
          ],
        },
      });

      if (!customer) {
        customer = await this.prisma.customer.create({
          data: {
            tenantId: store.tenantId,
            type: 'INDIVIDUAL',
            firstName: body.firstName || 'Online',
            lastName: body.lastName || 'Customer',
            email: body.email,
            phone: body.phone,
            address: body.shippingAddress?.street,
            city: body.shippingAddress?.city,
            country: body.shippingAddress?.country,
          },
        });
      }
    }

    // Calculate totals from items
    let subtotal = 0;
    const orderItems = [];

    for (const item of body.items) {
      const product = await this.prisma.product.findFirst({
        where: { id: item.productId, tenantId: store.tenantId, isActive: true, deletedAt: null },
      });

      if (!product) continue;

      const unitPrice = Number(product.sellingPrice);
      const quantity = item.quantity || 1;
      const itemTotal = unitPrice * quantity;
      subtotal += itemTotal;

      orderItems.push({
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        quantity,
        unitPrice,
        total: itemTotal,
      });
    }

    const shippingCost = body.shippingCost || 0;
    const taxAmount = subtotal * 0.16; // Default VAT
    const total = subtotal + shippingCost + taxAmount;

    // Generate order number
    const orderNumber = await this.generateOrderNumber(store.tenantId);

    // Create order
    const order = await this.prisma.onlineOrder.create({
      data: {
        tenantId: store.tenantId,
        storeId: store.id,
        customerId: customer?.id || null,
        orderNumber,
        status: 'PENDING',
        subtotal,
        shippingCost,
        taxAmount,
        total,
        paymentMethod: (body.paymentMethod as PaymentMethod) || PaymentMethod.CASH,
        paymentStatus: PaymentStatus.PENDING,
        shippingAddress: body.shippingAddress || {},
        billingAddress: body.billingAddress || {},
        notes: body.notes || null,
        source: body.source || 'WEB',
        metadata: { items: orderItems },
      },
    });

    this.eventEmitter.emit('ecommerce.order.placed', {
      tenantId: store.tenantId,
      storeId: store.id,
      orderId: order.id,
      orderNumber,
      total,
    });

    // Send notification to store owner
    this.eventEmitter.emit('notification.send', {
      tenantId: store.tenantId,
      type: 'NEW_ORDER',
      title: 'New Online Order',
      message: `Order #${orderNumber} received for KES ${total.toLocaleString()}`,
      data: { orderId: order.id },
    });

    return {
      order,
      message: 'Order placed successfully!',
    };
  }

  async updateStatus(tenantId: string, id: string, status: string, notes?: string) {
    const order = await this.findById(tenantId, id);

    const validTransitions: Record<string, string[]> = {
      PENDING: ['CONFIRMED', 'CANCELLED', 'REJECTED'],
      CONFIRMED: ['PROCESSING', 'CANCELLED'],
      PROCESSING: ['SHIPPED', 'CANCELLED'],
      SHIPPED: ['DELIVERED'],
      DELIVERED: [],
      CANCELLED: [],
      REJECTED: [],
    };

    if (!validTransitions[order.status]?.includes(status)) {
      throw new BadRequestException(
        `Cannot change order from ${order.status} to ${status}.`,
      );
    }

    return this.prisma.onlineOrder.update({
      where: { id },
      data: {
        status,
        notes: notes ? `${order.notes || ''}\n${status}: ${notes}` : order.notes,
      },
    });
  }

  async accept(tenantId: string, userId: string, id: string) {
    return this.updateStatus(tenantId, id, 'CONFIRMED', 'Order accepted');
  }

  async reject(tenantId: string, id: string, reason?: string) {
    return this.updateStatus(tenantId, id, 'REJECTED', reason || 'Order rejected');
  }

  async ship(tenantId: string, id: string, shippingInfo: any) {
    const order = await this.updateStatus(tenantId, id, 'SHIPPED',
      `Shipped via ${shippingInfo.carrier || 'N/A'}. Tracking: ${shippingInfo.trackingNumber || 'N/A'}`);

    this.eventEmitter.emit('ecommerce.order.shipped', {
      tenantId,
      orderId: id,
      trackingNumber: shippingInfo.trackingNumber,
    });

    return order;
  }

  async deliver(tenantId: string, id: string) {
    const order = await this.updateStatus(tenantId, id, 'DELIVERED', 'Order delivered');

    // Deduct stock
    const metadata = order.metadata as any;
    if (metadata?.items) {
      const warehouse = await this.prisma.warehouse.findFirst({
        where: { tenantId, isDefault: true },
      });

      if (warehouse) {
        for (const item of metadata.items) {
          try {
            await this.stockService.createMovement(tenantId, 'system', {
              productId: item.productId,
              warehouseId: warehouse.id,
              type: 'SALE',
              quantity: item.quantity,
              notes: `Online order ${order.orderNumber}`,
              referenceId: order.id,
              referenceType: 'ONLINE_ORDER',
            });
          } catch (error) {
            // Log but don't fail
            console.error(`Failed to deduct stock for order ${order.orderNumber}:`, error);
          }
        }
      }
    }

    return order;
  }

  async cancel(tenantId: string, id: string, reason?: string) {
    return this.updateStatus(tenantId, id, 'CANCELLED', reason || 'Order cancelled');
  }

  private async generateOrderNumber(tenantId: string): Promise<string> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { slug: true },
    });

    const prefix = tenant?.slug?.substring(0, 4).toUpperCase() || 'ORD';
    const today = new Date().toISOString().split('T')[0].replace(/-/g, '');
    const count = await this.prisma.onlineOrder.count({
      where: { tenantId, createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } },
    });

    return `${prefix}-${today}-${String(count + 1).padStart(4, '0')}`;
  }
}