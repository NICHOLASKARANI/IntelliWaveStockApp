import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
import { RedisService } from '@shared/cache/redis.service';
import * as QRCode from 'qrcode';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class QROrderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async generateQR(tenantId: string, body: { type: string; tableId?: string; storeId?: string }) {
    const code = `QR_${uuidv4().substring(0, 8).toUpperCase()}`;
    const url = `https://app.intelliwave.app/qr/${code}`;

    // Generate QR code image
    const qrImage = await QRCode.toDataURL(url, {
      width: 400,
      margin: 2,
      color: { dark: '#000000', light: '#ffffff' },
    });

    // Store QR code configuration
    const qrConfig = {
      tenantId,
      code,
      type: body.type,
      tableId: body.tableId || null,
      storeId: body.storeId || null,
      url,
      qrImage,
      createdAt: new Date().toISOString(),
      isActive: true,
    };

    // Store in Redis (in production, use database)
    await this.redis.set(`qr:${code}`, qrConfig, 86400 * 365); // 1 year

    return {
      code,
      url,
      qrImage,
      type: body.type,
      tableId: body.tableId,
    };
  }

  async findAll(tenantId: string) {
    // In production, query database
    const keys = await this.redis.getClient().keys(`qr:QR_*`);
    const codes = [];

    for (const key of keys) {
      const data = await this.redis.get<any>(key.replace('intelliwave:', ''));
      if (data && data.tenantId === tenantId) {
        codes.push(data);
      }
    }

    return { data: codes };
  }

  async getMenu(code: string) {
    const qrConfig = await this.redis.get<any>(`qr:${code}`);
    if (!qrConfig) throw new NotFoundException('QR code not found or expired.');

    // Get store and products
    const store = await this.prisma.onlineStore.findFirst({
      where: { tenantId: qrConfig.tenantId, isActive: true, isPublished: true },
      include: {
        products: {
          include: {
            product: {
              include: {
                category: { select: { name: true } },
              },
            },
          },
        },
      },
    });

    if (!store) throw new NotFoundException('Store not available.');

    const categories = store.products.reduce((acc: any, sp) => {
      const catName = sp.product.category?.name || 'Uncategorized';
      if (!acc[catName]) acc[catName] = [];
      acc[catName].push({
        id: sp.product.id,
        name: sp.product.name,
        description: sp.product.description,
        price: Number(sp.product.sellingPrice),
        image: sp.product.images?.[0] || null,
        isAvailable: sp.product.isActive,
      });
      return acc;
    }, {});

    return {
      store: { name: store.name, description: store.description },
      tableId: qrConfig.tableId,
      menu: categories,
    };
  }

  async placeOrder(code: string, body: any) {
    const qrConfig = await this.redis.get<any>(`qr:${code}`);
    if (!qrConfig) throw new NotFoundException('QR code not found.');

    // Create order similar to public order
    const orderNumber = `QR-${Date.now().toString(36).toUpperCase()}`;

    const order = await this.prisma.onlineOrder.create({
      data: {
        tenantId: qrConfig.tenantId,
        storeId: qrConfig.storeId,
        orderNumber,
        status: 'PENDING',
        subtotal: body.subtotal || 0,
        shippingCost: 0,
        taxAmount: body.taxAmount || 0,
        discountAmount: body.discountAmount || 0,
        total: body.total || 0,
        paymentMethod: body.paymentMethod || 'CASH',
        paymentStatus: 'PENDING',
        notes: body.notes || `Table: ${qrConfig.tableId || 'N/A'}`,
        source: 'QR',
        metadata: {
          items: body.items,
          tableId: qrConfig.tableId,
          qrCode: code,
        },
      },
    });

    return {
      order,
      message: 'Order placed successfully! We will serve you shortly.',
    };
  }
}