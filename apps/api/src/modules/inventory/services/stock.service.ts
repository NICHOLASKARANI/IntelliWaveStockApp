import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
import { RedisService } from '@shared/cache/redis.service';
import { EventEmitter2 } from '@nestjs/event-emitter';

@Injectable()
export class StockService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async getStockLevels(tenantId: string, query: any) {
    const { warehouseId, productId, lowStock } = query;

    const where: any = {
      product: { tenantId, deletedAt: null },
    };

    if (warehouseId) where.warehouseId = warehouseId;
    if (productId) where.productId = productId;

    const stockItems = await this.prisma.stockItem.findMany({
      where,
      include: {
        product: {
          select: {
            id: true,
            name: true,
            sku: true,
            barcode: true,
            sellingPrice: true,
            costPrice: true,
            reorderPoint: true,
            reorderQuantity: true,
            unit: { select: { name: true, symbol: true } },
            category: { select: { name: true } },
          },
        },
        warehouse: {
          select: { id: true, name: true, code: true },
        },
        batch: {
          select: { id: true, batchNumber: true, expiryDate: true },
        },
      },
      orderBy: [{ product: { name: 'asc' } }],
    });

    let filteredItems = stockItems;

    if (lowStock === 'true') {
      filteredItems = stockItems.filter(
        (si) => si.quantity <= (si.product.reorderPoint || 0),
      );
    }

    return {
      data: filteredItems.map((si) => ({
        ...si,
        stockValue: Number(si.quantity) * Number(si.product.costPrice),
        retailValue: Number(si.quantity) * Number(si.product.sellingPrice),
        isLowStock: si.quantity <= (si.product.reorderPoint || 0),
      })),
      summary: {
        totalItems: filteredItems.length,
        totalQuantity: filteredItems.reduce((sum, si) => sum + Number(si.quantity), 0),
        totalValue: filteredItems.reduce(
          (sum, si) => sum + Number(si.quantity) * Number(si.product.costPrice),
          0,
        ),
        totalRetailValue: filteredItems.reduce(
          (sum, si) => sum + Number(si.quantity) * Number(si.product.sellingPrice),
          0,
        ),
        lowStockCount: filteredItems.filter(
          (si) => si.quantity <= (si.product.reorderPoint || 0),
        ).length,
      },
    };
  }

  async getProductStock(tenantId: string, productId: string) {
    const stockItems = await this.prisma.stockItem.findMany({
      where: {
        productId,
        product: { tenantId },
      },
      include: {
        warehouse: { select: { id: true, name: true, code: true } },
        batch: { select: { id: true, batchNumber: true, expiryDate: true } },
        product: {
          select: {
            id: true,
            name: true,
            sku: true,
            sellingPrice: true,
            costPrice: true,
            reorderPoint: true,
            reorderQuantity: true,
          },
        },
      },
    });

    if (stockItems.length === 0) {
      // Return zero stock for all warehouses
      const warehouses = await this.prisma.warehouse.findMany({
        where: { tenantId, deletedAt: null, isActive: true },
        select: { id: true, name: true, code: true },
      });

      const product = await this.prisma.product.findFirst({
        where: { id: productId, tenantId },
        select: { name: true, sku: true },
      });

      return {
        product: product || { name: 'Unknown', sku: 'N/A' },
        stockItems: warehouses.map((w) => ({
          warehouse: w,
          quantity: 0,
          reservedQty: 0,
          availableQty: 0,
          batch: null,
        })),
        totalStock: 0,
        isLowStock: true,
      };
    }

    const totalStock = stockItems.reduce((sum, si) => sum + Number(si.quantity), 0);

    return {
      product: {
        id: stockItems[0].product.id,
        name: stockItems[0].product.name,
        sku: stockItems[0].product.sku,
        sellingPrice: stockItems[0].product.sellingPrice,
        costPrice: stockItems[0].product.costPrice,
        reorderPoint: stockItems[0].product.reorderPoint,
        reorderQuantity: stockItems[0].product.reorderQuantity,
      },
      stockItems: stockItems.map((si) => ({
        warehouse: si.warehouse,
        batch: si.batch,
        quantity: Number(si.quantity),
        reservedQty: Number(si.reservedQty),
        availableQty: Number(si.availableQty),
      })),
      totalStock,
      stockValue: totalStock * Number(stockItems[0].product.costPrice),
      retailValue: totalStock * Number(stockItems[0].product.sellingPrice),
      isLowStock: totalStock <= (stockItems[0].product.reorderPoint || 0),
    };
  }

  async createMovement(tenantId: string, userId: string, dto: any) {
    const { productId, warehouseId, type, quantity, unitCost, batchId, notes } = dto;

    // Get current stock
    let stockItem = await this.prisma.stockItem.findFirst({
      where: {
        productId,
        warehouseId,
        batchId: batchId || null,
      },
    });

    const beforeQty = stockItem ? Number(stockItem.quantity) : 0;
    let afterQty = beforeQty;

    switch (type) {
      case 'PURCHASE':
      case 'RETURN':
      case 'TRANSFER_IN':
      case 'ADJUSTMENT':
        afterQty = beforeQty + Number(quantity);
        break;
      case 'SALE':
      case 'TRANSFER_OUT':
      case 'WASTE':
        afterQty = beforeQty - Number(quantity);
        break;
      default:
        throw new BadRequestException(`Invalid movement type: ${type}`);
    }

    // Validate no negative stock
    if (afterQty < 0) {
      throw new BadRequestException(
        `Insufficient stock. Current stock: ${beforeQty}, requested: ${quantity}`,
      );
    }

    // Update or create stock item
    if (stockItem) {
      await this.prisma.stockItem.update({
        where: { id: stockItem.id },
        data: {
          quantity: afterQty,
          availableQty: afterQty - Number(stockItem.reservedQty),
        },
      });
    } else {
      stockItem = await this.prisma.stockItem.create({
        data: {
          productId,
          warehouseId,
          batchId: batchId || null,
          quantity: afterQty,
          availableQty: afterQty,
          minStock: 0,
          maxStock: 10000,
        },
      });
    }

    // Create movement record
    const movement = await this.prisma.stockMovement.create({
      data: {
        tenantId,
        productId,
        variantId: dto.variantId || null,
        warehouseId,
        batchId: batchId || null,
        type,
        quantity: Number(quantity),
        beforeQty,
        afterQty,
        unitCost: unitCost || 0,
        totalCost: (unitCost || 0) * Number(quantity),
        referenceId: dto.referenceId || null,
        referenceType: dto.referenceType || null,
        notes,
        createdById: userId,
      },
    });

    // Emit events
    this.eventEmitter.emit('stock.movement', {
      tenantId,
      productId,
      warehouseId,
      type,
      quantity,
      afterQty,
    });

    // Check low stock
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: { reorderPoint: true, name: true },
    });

    if (product && afterQty <= (product.reorderPoint || 0)) {
      this.eventEmitter.emit('stock.low', {
        tenantId,
        productId,
        productName: product.name,
        currentStock: afterQty,
        reorderPoint: product.reorderPoint,
      });
    }

    // Check out of stock
    if (afterQty <= 0) {
      this.eventEmitter.emit('stock.out', {
        tenantId,
        productId,
        productName: product?.name,
      });
    }

    await this.redis.delByPattern(`stock:${tenantId}:*`);

    return movement;
  }

  async transferStock(tenantId: string, userId: string, dto: any) {
    const { productId, fromWarehouseId, toWarehouseId, quantity, batchId } = dto;

    if (fromWarehouseId === toWarehouseId) {
      throw new BadRequestException('Source and destination warehouses must be different.');
    }

    // Remove from source
    await this.createMovement(tenantId, userId, {
      productId,
      warehouseId: fromWarehouseId,
      type: 'TRANSFER_OUT',
      quantity,
      batchId,
      notes: `Transfer to warehouse ${toWarehouseId}`,
    });

    // Add to destination
    await this.createMovement(tenantId, userId, {
      productId,
      warehouseId: toWarehouseId,
      type: 'TRANSFER_IN',
      quantity,
      batchId,
      notes: `Transfer from warehouse ${fromWarehouseId}`,
    });

    return { message: 'Stock transferred successfully.' };
  }

  async adjustStock(tenantId: string, userId: string, dto: any) {
    const { productId, warehouseId, newQuantity, reason } = dto;

    const stockItem = await this.prisma.stockItem.findFirst({
      where: { productId, warehouseId },
    });

    const currentQty = stockItem ? Number(stockItem.quantity) : 0;
    const adjustment = newQuantity - currentQty;

    return this.createMovement(tenantId, userId, {
      productId,
      warehouseId,
      type: 'ADJUSTMENT',
      quantity: Math.abs(adjustment),
      notes: `Stock adjustment: ${reason || 'Manual adjustment'}. New quantity: ${newQuantity}`,
    });
  }

  async getMovements(tenantId: string, params: any) {
    const { productId, warehouseId, type, skip = 0, take = 20, startDate, endDate } = params;

    const where: any = { tenantId };

    if (productId) where.productId = productId;
    if (warehouseId) where.warehouseId = warehouseId;
    if (type) where.type = type;
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate) where.createdAt.lte = new Date(endDate);
    }

    const [movements, total] = await Promise.all([
      this.prisma.stockMovement.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          product: { select: { name: true, sku: true } },
          warehouse: { select: { name: true } },
          batch: { select: { batchNumber: true } },
          createdBy: { select: { firstName: true, lastName: true } },
        },
      }),
      this.prisma.stockMovement.count({ where }),
    ]);

    return {
      data: movements,
      pagination: {
        page: Math.floor(skip / take) + 1,
        limit: take,
        total,
        totalPages: Math.ceil(total / take),
      },
    };
  }

  async getLowStockAlerts(tenantId: string) {
    const lowStockItems = await this.prisma.stockItem.findMany({
      where: {
        product: { tenantId, deletedAt: null, isActive: true },
        quantity: {
          lte: this.prisma.raw('COALESCE(products.reorder_point, 0)'),
        },
      },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            sku: true,
            sellingPrice: true,
            reorderPoint: true,
            reorderQuantity: true,
            unit: { select: { symbol: true } },
          },
        },
        warehouse: { select: { id: true, name: true } },
      },
      orderBy: { quantity: 'asc' },
    });

    return {
      data: lowStockItems.map((si) => ({
        productId: si.product.id,
        productName: si.product.name,
        sku: si.product.sku,
        warehouse: si.warehouse.name,
        currentStock: Number(si.quantity),
        reorderPoint: si.product.reorderPoint,
        reorderQuantity: si.product.reorderQuantity,
        suggestedOrder: (si.product.reorderQuantity || 50) - Number(si.quantity),
        unit: si.product.unit?.symbol,
      })),
      total: lowStockItems.length,
    };
  }

  async getInventoryValue(tenantId: string) {
    const stockItems = await this.prisma.stockItem.findMany({
      where: {
        product: { tenantId, deletedAt: null },
        quantity: { gt: 0 },
      },
      include: {
        product: {
          select: { costPrice: true, sellingPrice: true, categoryId: true },
        },
        warehouse: { select: { name: true } },
      },
    });

    const totalCostValue = stockItems.reduce(
      (sum, si) => sum + Number(si.quantity) * Number(si.product.costPrice),
      0,
    );

    const totalRetailValue = stockItems.reduce(
      (sum, si) => sum + Number(si.quantity) * Number(si.product.sellingPrice),
      0,
    );

    // Group by warehouse
    const byWarehouse = stockItems.reduce(
      (acc, si) => {
        const key = si.warehouse.name;
        if (!acc[key]) acc[key] = { costValue: 0, retailValue: 0, itemCount: 0 };
        acc[key].costValue += Number(si.quantity) * Number(si.product.costPrice);
        acc[key].retailValue += Number(si.quantity) * Number(si.product.sellingPrice);
        acc[key].itemCount++;
        return acc;
      },
      {} as Record<string, any>,
    );

    return {
      totalCostValue,
      totalRetailValue,
      potentialProfit: totalRetailValue - totalCostValue,
      profitMargin: totalCostValue > 0
        ? ((totalRetailValue - totalCostValue) / totalRetailValue) * 100
        : 0,
      byWarehouse,
    };
  }
}