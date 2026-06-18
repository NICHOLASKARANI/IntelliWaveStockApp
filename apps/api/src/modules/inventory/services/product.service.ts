import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
import { RedisService } from '@shared/cache/redis.service';
import { StorageService } from '@shared/storage/storage.service';
import { OpenSearchService } from '@shared/search/opensearch.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Prisma } from '@prisma/client';

@Injectable()
export class ProductService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly storage: StorageService,
    private readonly openSearch: OpenSearchService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async findAll(tenantId: string, query: any) {
    const {
      skip = 0,
      take = 20,
      search,
      categoryId,
      brandId,
      isActive,
      lowStock,
      expiring,
      sortBy = 'createdAt',
      sortOrder = 'desc',
    } = query;

    const where: any = {
      tenantId,
      deletedAt: null,
    };

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { sku: { contains: search, mode: 'insensitive' } },
        { barcode: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (categoryId) where.categoryId = categoryId;
    if (brandId) where.brandId = brandId;
    if (isActive !== undefined) where.isActive = isActive === 'true';

    if (lowStock === 'true') {
      where.stockItems = {
        some: {
          quantity: {
            lte: Prisma.raw('COALESCE(products.reorder_point, 0)'),
          },
        },
      };
    }

    if (expiring === 'true') {
      where.batches = {
        some: {
          expiryDate: {
            lte: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
            gt: new Date(),
          },
        },
      };
    }

    const [products, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip: parseInt(String(skip)),
        take: parseInt(String(take)),
        orderBy: { [sortBy]: sortOrder },
        include: {
          category: { select: { id: true, name: true } },
          brand: { select: { id: true, name: true } },
          unit: { select: { id: true, name: true, symbol: true } },
          variants: {
            where: { isActive: true },
            select: { id: true, name: true, sku: true, priceAdjustment: true },
          },
          stockItems: {
            select: {
              id: true,
              warehouseId: true,
              quantity: true,
              warehouse: { select: { id: true, name: true } },
            },
          },
          _count: {
            select: {
              batches: true,
              serialNumbers: true,
            },
          },
        },
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      data: products.map((p) => ({
        ...p,
        totalStock: p.stockItems.reduce((sum, si) => sum + Number(si.quantity), 0),
      })),
      pagination: {
        page: Math.floor(parseInt(String(skip)) / parseInt(String(take))) + 1,
        limit: parseInt(String(take)),
        total,
        totalPages: Math.ceil(total / parseInt(String(take))),
      },
    };
  }

  async findById(tenantId: string, id: string) {
    const product = await this.prisma.product.findFirst({
      where: { id, tenantId, deletedAt: null },
      include: {
        category: true,
        brand: true,
        unit: true,
        variants: {
          where: { isActive: true },
        },
        stockItems: {
          include: {
            warehouse: true,
            batch: {
              select: { id: true, batchNumber: true, expiryDate: true },
            },
          },
        },
        batches: {
          where: { isActive: true, quantity: { gt: 0 } },
          orderBy: { expiryDate: 'asc' },
        },
        serialNumbers: {
          where: { status: 'AVAILABLE' },
          select: { id: true, serialNumber: true, warehouseId: true },
        },
        stockMovements: {
          take: 20,
          orderBy: { createdAt: 'desc' },
          include: {
            warehouse: { select: { name: true } },
            createdBy: { select: { firstName: true, lastName: true } },
          },
        },
      },
    });

    if (!product) {
      throw new NotFoundException('Product not found.');
    }

    return {
      ...product,
      totalStock: product.stockItems.reduce((sum, si) => sum + Number(si.quantity), 0),
      availableStock: product.stockItems.reduce((sum, si) => sum + Number(si.availableQty), 0),
    };
  }

  async findBySku(tenantId: string, sku: string) {
    const product = await this.prisma.product.findFirst({
      where: { tenantId, sku, deletedAt: null },
      include: {
        stockItems: {
          include: { warehouse: { select: { name: true } } },
        },
      },
    });

    if (!product) {
      throw new NotFoundException(`Product with SKU ${sku} not found.`);
    }

    return product;
  }

  async findByBarcode(tenantId: string, barcode: string) {
    // Check product barcode
    let product = await this.prisma.product.findFirst({
      where: { tenantId, barcode, deletedAt: null },
    });

    // Check variant barcode
    if (!product) {
      const variant = await this.prisma.productVariant.findFirst({
        where: { barcode },
        include: { product: true },
      });
      if (variant && variant.product.tenantId === tenantId) {
        product = variant.product;
      }
    }

    if (!product) {
      throw new NotFoundException(`Product with barcode ${barcode} not found.`);
    }

    return this.findById(tenantId, product.id);
  }

  async create(tenantId: string, userId: string, dto: any) {
    // Generate SKU if not provided
    if (!dto.sku) {
      dto.sku = await this.generateSku(tenantId);
    }

    // Check SKU uniqueness
    const existingSku = await this.prisma.product.findFirst({
      where: { tenantId, sku: dto.sku, deletedAt: null },
    });

    if (existingSku) {
      throw new BadRequestException(`Product with SKU ${dto.sku} already exists.`);
    }

    // Check barcode uniqueness if provided
    if (dto.barcode) {
      const existingBarcode = await this.prisma.product.findFirst({
        where: { tenantId, barcode: dto.barcode, deletedAt: null },
      });
      if (existingBarcode) {
        throw new BadRequestException(`Product with barcode ${dto.barcode} already exists.`);
      }
    }

    const product = await this.prisma.product.create({
      data: {
        tenantId,
        name: dto.name,
        slug: dto.slug || this.slugify(dto.name),
        sku: dto.sku,
        barcode: dto.barcode,
        description: dto.description,
        categoryId: dto.categoryId,
        brandId: dto.brandId,
        unitId: dto.unitId,
        costPrice: dto.costPrice || 0,
        sellingPrice: dto.sellingPrice || 0,
        wholesalePrice: dto.wholesalePrice,
        minPrice: dto.minPrice,
        maxPrice: dto.maxPrice,
        taxRate: dto.taxRate || 0,
        taxInclusive: dto.taxInclusive || false,
        reorderPoint: dto.reorderPoint,
        reorderQuantity: dto.reorderQuantity,
        weight: dto.weight,
        weightUnit: dto.weightUnit,
        dimensions: dto.dimensions,
        trackInventory: dto.trackInventory !== false,
        trackExpiry: dto.trackExpiry || false,
        trackSerial: dto.trackSerial || false,
        trackBatch: dto.trackBatch || false,
        hasVariants: dto.hasVariants || false,
        isService: dto.isService || false,
        isActive: dto.isActive !== false,
        attributes: dto.attributes || {},
        tags: dto.tags || [],
        metaTitle: dto.metaTitle,
        metaDescription: dto.metaDescription,
      },
    });

    // Create variants if provided
    if (dto.variants && dto.variants.length > 0) {
      for (const variant of dto.variants) {
        await this.prisma.productVariant.create({
          data: {
            productId: product.id,
            name: variant.name,
            sku: variant.sku || `${dto.sku}-${variant.name.substring(0, 3).toUpperCase()}`,
            barcode: variant.barcode,
            attributes: variant.attributes || {},
            priceAdjustment: variant.priceAdjustment || 0,
            costAdjustment: variant.costAdjustment || 0,
            weight: variant.weight,
            isDefault: variant.isDefault || false,
          },
        });
      }
    }

    // Create initial stock if provided
    if (dto.initialStock && dto.warehouseId) {
      await this.prisma.stockItem.create({
        data: {
          productId: product.id,
          warehouseId: dto.warehouseId,
          quantity: dto.initialStock,
          availableQty: dto.initialStock,
          minStock: dto.reorderPoint,
          maxStock: dto.maxStock || 1000,
        },
      });

      // Create stock movement record
      await this.prisma.stockMovement.create({
        data: {
          tenantId,
          productId: product.id,
          warehouseId: dto.warehouseId,
          type: 'PURCHASE',
          quantity: dto.initialStock,
          beforeQty: 0,
          afterQty: dto.initialStock,
          unitCost: dto.costPrice,
          totalCost: dto.costPrice * dto.initialStock,
          notes: 'Initial stock',
          createdById: userId,
        },
      });
    }

    // Index in OpenSearch
    await this.openSearch.index('products', product.id, {
      name: product.name,
      sku: product.sku,
      barcode: product.barcode,
      description: product.description,
      category: dto.categoryName,
      brand: dto.brandName,
    });

    // Emit event
    this.eventEmitter.emit('product.created', {
      tenantId,
      productId: product.id,
      productName: product.name,
      userId,
    });

    // Invalidate cache
    await this.redis.delByPattern(`products:${tenantId}:*`);

    return this.findById(tenantId, product.id);
  }

  async update(tenantId: string, id: string, dto: any) {
    const product = await this.findById(tenantId, id);

    // Check SKU uniqueness if changed
    if (dto.sku && dto.sku !== product.sku) {
      const existingSku = await this.prisma.product.findFirst({
        where: { tenantId, sku: dto.sku, id: { not: id }, deletedAt: null },
      });
      if (existingSku) {
        throw new BadRequestException(`Product with SKU ${dto.sku} already exists.`);
      }
    }

    const updated = await this.prisma.product.update({
      where: { id },
      data: {
        ...(dto.name && { name: dto.name }),
        ...(dto.slug && { slug: dto.slug }),
        ...(dto.sku && { sku: dto.sku }),
        ...(dto.barcode !== undefined && { barcode: dto.barcode }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.categoryId !== undefined && { categoryId: dto.categoryId }),
        ...(dto.brandId !== undefined && { brandId: dto.brandId }),
        ...(dto.unitId !== undefined && { unitId: dto.unitId }),
        ...(dto.costPrice !== undefined && { costPrice: dto.costPrice }),
        ...(dto.sellingPrice !== undefined && { sellingPrice: dto.sellingPrice }),
        ...(dto.wholesalePrice !== undefined && { wholesalePrice: dto.wholesalePrice }),
        ...(dto.minPrice !== undefined && { minPrice: dto.minPrice }),
        ...(dto.maxPrice !== undefined && { maxPrice: dto.maxPrice }),
        ...(dto.taxRate !== undefined && { taxRate: dto.taxRate }),
        ...(dto.taxInclusive !== undefined && { taxInclusive: dto.taxInclusive }),
        ...(dto.reorderPoint !== undefined && { reorderPoint: dto.reorderPoint }),
        ...(dto.reorderQuantity !== undefined && { reorderQuantity: dto.reorderQuantity }),
        ...(dto.weight !== undefined && { weight: dto.weight }),
        ...(dto.weightUnit !== undefined && { weightUnit: dto.weightUnit }),
        ...(dto.dimensions !== undefined && { dimensions: dto.dimensions }),
        ...(dto.trackInventory !== undefined && { trackInventory: dto.trackInventory }),
        ...(dto.trackExpiry !== undefined && { trackExpiry: dto.trackExpiry }),
        ...(dto.trackSerial !== undefined && { trackSerial: dto.trackSerial }),
        ...(dto.trackBatch !== undefined && { trackBatch: dto.trackBatch }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        ...(dto.isFeatured !== undefined && { isFeatured: dto.isFeatured }),
        ...(dto.attributes !== undefined && { attributes: dto.attributes }),
        ...(dto.tags !== undefined && { tags: dto.tags }),
        ...(dto.metaTitle !== undefined && { metaTitle: dto.metaTitle }),
        ...(dto.metaDescription !== undefined && { metaDescription: dto.metaDescription }),
      },
    });

    // Update OpenSearch
    await this.openSearch.update('products', id, {
      name: updated.name,
      sku: updated.sku,
      barcode: updated.barcode,
      description: updated.description,
    });

    this.eventEmitter.emit('product.updated', {
      tenantId,
      productId: id,
      changes: dto,
    });

    await this.redis.delByPattern(`products:${tenantId}:*`);
    await this.redis.del(`product:${id}`);

    return this.findById(tenantId, id);
  }

  async delete(tenantId: string, id: string) {
    await this.findById(tenantId, id);

    // Check if product has pending orders or sales
    const pendingSales = await this.prisma.saleItem.count({
      where: {
        productId: id,
        sale: { status: { in: ['PENDING', 'ON_HOLD'] } },
      },
    });

    if (pendingSales > 0) {
      throw new BadRequestException(
        'Cannot delete product with pending sales. Please complete or void pending sales first.',
      );
    }

    await this.prisma.product.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });

    await this.openSearch.delete('products', id);

    this.eventEmitter.emit('product.deleted', {
      tenantId,
      productId: id,
    });

    await this.redis.delByPattern(`products:${tenantId}:*`);
    await this.redis.del(`product:${id}`);

    return { message: 'Product deleted successfully.' };
  }

  async uploadImage(tenantId: string, id: string, file: Express.Multer.File) {
    await this.findById(tenantId, id);

    const url = await this.storage.upload(
      `products/${tenantId}/${id}/${file.originalname}`,
      file.buffer,
      file.mimetype,
      true, // public
    );

    await this.prisma.product.update({
      where: { id },
      data: {
        images: {
          push: url,
        },
      },
    });

    await this.redis.del(`product:${id}`);

    return { url };
  }

  async importFromFile(tenantId: string, userId: string, file: Express.Multer.File) {
    const { parse } = await import('csv-parse/sync');
    const records = parse(file.buffer.toString(), {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });

    const results = {
      total: records.length,
      imported: 0,
      skipped: 0,
      errors: [] as any[],
    };

    for (const record of records) {
      try {
        await this.create(tenantId, userId, {
          name: record.name,
          sku: record.sku || null,
          barcode: record.barcode || null,
          description: record.description,
          categoryId: record.categoryId,
          costPrice: parseFloat(record.cost_price) || 0,
          sellingPrice: parseFloat(record.selling_price) || 0,
          reorderPoint: parseInt(record.reorder_point) || 10,
          reorderQuantity: parseInt(record.reorder_quantity) || 50,
          initialStock: parseInt(record.initial_stock) || 0,
          warehouseId: record.warehouse_id,
        });
        results.imported++;
      } catch (error) {
        results.skipped++;
        results.errors.push({
          row: record,
          error: error.message,
        });
      }
    }

    return results;
  }

  async exportToFile(tenantId: string, query: any) {
    const { data: products } = await this.findAll(tenantId, {
      ...query,
      skip: 0,
      take: 100000,
    });

    // In production, generate Excel/CSV file
    const exportData = products.map((p) => ({
      name: p.name,
      sku: p.sku,
      barcode: p.barcode,
      category: p.category?.name,
      brand: p.brand?.name,
      cost_price: p.costPrice,
      selling_price: p.sellingPrice,
      total_stock: p.totalStock,
      reorder_point: p.reorderPoint,
      is_active: p.isActive,
    }));

    return {
      data: exportData,
      format: 'csv',
      totalRecords: exportData.length,
    };
  }

  async search(tenantId: string, query: string) {
    // Try OpenSearch first
    try {
      const searchResults = await this.openSearch.search('products', {
        query: {
          multi_match: {
            query,
            fields: ['name^3', 'sku^2', 'barcode^2', 'description'],
          },
        },
        filter: { term: { tenantId } },
        size: 20,
      });

      if (searchResults.hits?.length > 0) {
        const productIds = searchResults.hits.map((h) => h._id);
        const products = await this.prisma.product.findMany({
          where: { id: { in: productIds }, deletedAt: null },
          include: {
            category: { select: { name: true } },
            stockItems: {
              select: { quantity: true, warehouse: { select: { name: true } } },
            },
          },
        });

        return {
          data: products.map((p) => ({
            ...p,
            totalStock: p.stockItems.reduce((sum, si) => sum + Number(si.quantity), 0),
          })),
        };
      }
    } catch (error) {
      // Fallback to database search
    }

    // Fallback database search
    return this.findAll(tenantId, { search: query, take: 20 });
  }

  private async generateSku(tenantId: string): Promise<string> {
    const count = await this.prisma.product.count({ where: { tenantId } });
    return `PROD-${String(count + 1).padStart(6, '0')}`;
  }

  private slugify(text: string): string {
    return text
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }
}