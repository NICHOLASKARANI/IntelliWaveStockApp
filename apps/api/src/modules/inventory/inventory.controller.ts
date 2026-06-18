import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiQuery, ApiConsumes } from '@nestjs/swagger';
import { RolesGuard } from '@core/guards/roles.guard';
import { PermissionsGuard } from '@core/guards/permissions.guard';
import { TenantGuard } from '@core/guards/tenant.guard';
import { Roles } from '@core/decorators/roles.decorator';
import { RequirePermissions } from '@core/decorators/permissions.decorator';
import { CurrentUser } from '@core/decorators/current-user.decorator';
import { AuditLog } from '@core/decorators/audit-log.decorator';
import { UserRole } from '@prisma/client';
import { InventoryService } from './inventory.service';
import { ProductService } from './services/product.service';
import { CategoryService } from './services/category.service';
import { WarehouseService } from './services/warehouse.service';
import { StockService } from './services/stock.service';
import { BatchService } from './services/batch.service';
import { SerialNumberService } from './services/serial-number.service';
import { StockCountService } from './services/stock-count.service';
import { BrandService } from './services/brand.service';
import { UnitService } from './services/unit.service';
import {
  CreateProductDto,
  UpdateProductDto,
  CreateCategoryDto,
  UpdateCategoryDto,
  CreateWarehouseDto,
  UpdateWarehouseDto,
  CreateBatchDto,
  StockMovementDto,
  StockTransferDto,
  StockAdjustmentDto,
  CreateStockCountDto,
  UpdateStockCountDto,
  CreateBrandDto,
  CreateUnitDto,
  ProductQueryDto,
  StockQueryDto,
} from './dto/inventory.dto';

@ApiTags('Inventory')
@Controller('inventory')
@UseGuards(TenantGuard, RolesGuard, PermissionsGuard)
@ApiBearerAuth('JWT-auth')
export class InventoryController {
  constructor(
    private readonly inventoryService: InventoryService,
    private readonly productService: ProductService,
    private readonly categoryService: CategoryService,
    private readonly warehouseService: WarehouseService,
    private readonly stockService: StockService,
    private readonly batchService: BatchService,
    private readonly serialNumberService: SerialNumberService,
    private readonly stockCountService: StockCountService,
    private readonly brandService: BrandService,
    private readonly unitService: UnitService,
  ) {}

  // ==========================================================================
  // PRODUCTS
  // ==========================================================================

  @Get('products')
  @RequirePermissions('inventory.view')
  @ApiOperation({ summary: 'List all products' })
  @ApiQuery({ name: 'skip', required: false })
  @ApiQuery({ name: 'take', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'categoryId', required: false })
  @ApiQuery({ name: 'brandId', required: false })
  @ApiQuery({ name: 'isActive', required: false })
  @ApiQuery({ name: 'lowStock', required: false })
  @ApiQuery({ name: 'expiring', required: false })
  async findAllProducts(
    @CurrentUser() user: any,
    @Query() query: ProductQueryDto,
  ) {
    return this.productService.findAll(user.tenantId, query);
  }

  @Get('products/:id')
  @RequirePermissions('inventory.view')
  @ApiOperation({ summary: 'Get product by ID' })
  async findProductById(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.productService.findById(user.tenantId, id);
  }

  @Get('products/sku/:sku')
  @RequirePermissions('inventory.view')
  @ApiOperation({ summary: 'Get product by SKU' })
  async findProductBySku(
    @CurrentUser() user: any,
    @Param('sku') sku: string,
  ) {
    return this.productService.findBySku(user.tenantId, sku);
  }

  @Get('products/barcode/:barcode')
  @RequirePermissions('inventory.view')
  @ApiOperation({ summary: 'Get product by barcode' })
  async findProductByBarcode(
    @CurrentUser() user: any,
    @Param('barcode') barcode: string,
  ) {
    return this.productService.findByBarcode(user.tenantId, barcode);
  }

  @Post('products')
  @RequirePermissions('inventory.manage')
  @AuditLog('CREATE_PRODUCT', 'Product')
  @ApiOperation({ summary: 'Create new product' })
  @ApiResponse({ status: 201, description: 'Product created' })
  @HttpCode(HttpStatus.CREATED)
  async createProduct(
    @CurrentUser() user: any,
    @Body() dto: CreateProductDto,
  ) {
    return this.productService.create(user.tenantId, user.id, dto);
  }

  @Put('products/:id')
  @RequirePermissions('inventory.manage')
  @AuditLog('UPDATE_PRODUCT', 'Product')
  @ApiOperation({ summary: 'Update product' })
  async updateProduct(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.productService.update(user.tenantId, id, dto);
  }

  @Delete('products/:id')
  @RequirePermissions('inventory.manage')
  @AuditLog('DELETE_PRODUCT', 'Product')
  @ApiOperation({ summary: 'Delete product (soft delete)' })
  @HttpCode(HttpStatus.OK)
  async deleteProduct(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.productService.delete(user.tenantId, id);
  }

  @Post('products/:id/image')
  @RequirePermissions('inventory.manage')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('image'))
  @ApiOperation({ summary: 'Upload product image' })
  async uploadProductImage(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.productService.uploadImage(user.tenantId, id, file);
  }

  @Post('products/import')
  @RequirePermissions('inventory.manage')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({ summary: 'Import products from CSV/Excel' })
  async importProducts(
    @CurrentUser() user: any,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.productService.importFromFile(user.tenantId, user.id, file);
  }

  @Get('products/export')
  @RequirePermissions('inventory.view')
  @ApiOperation({ summary: 'Export products to CSV/Excel' })
  async exportProducts(
    @CurrentUser() user: any,
    @Query() query: ProductQueryDto,
  ) {
    return this.productService.exportToFile(user.tenantId, query);
  }

  // ==========================================================================
  // CATEGORIES
  // ==========================================================================

  @Get('categories')
  @RequirePermissions('inventory.view')
  @ApiOperation({ summary: 'List all categories' })
  async findAllCategories(@CurrentUser() user: any) {
    return this.categoryService.findAll(user.tenantId);
  }

  @Get('categories/tree')
  @RequirePermissions('inventory.view')
  @ApiOperation({ summary: 'Get category tree' })
  async getCategoryTree(@CurrentUser() user: any) {
    return this.categoryService.getTree(user.tenantId);
  }

  @Post('categories')
  @RequirePermissions('inventory.manage')
  @AuditLog('CREATE_CATEGORY', 'Category')
  @ApiOperation({ summary: 'Create new category' })
  @HttpCode(HttpStatus.CREATED)
  async createCategory(
    @CurrentUser() user: any,
    @Body() dto: CreateCategoryDto,
  ) {
    return this.categoryService.create(user.tenantId, dto);
  }

  @Put('categories/:id')
  @RequirePermissions('inventory.manage')
  @AuditLog('UPDATE_CATEGORY', 'Category')
  @ApiOperation({ summary: 'Update category' })
  async updateCategory(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.categoryService.update(user.tenantId, id, dto);
  }

  @Delete('categories/:id')
  @RequirePermissions('inventory.manage')
  @AuditLog('DELETE_CATEGORY', 'Category')
  @ApiOperation({ summary: 'Delete category' })
  @HttpCode(HttpStatus.OK)
  async deleteCategory(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.categoryService.delete(user.tenantId, id);
  }

  // ==========================================================================
  // BRANDS
  // ==========================================================================

  @Get('brands')
  @RequirePermissions('inventory.view')
  @ApiOperation({ summary: 'List all brands' })
  async findAllBrands(@CurrentUser() user: any) {
    return this.brandService.findAll(user.tenantId);
  }

  @Post('brands')
  @RequirePermissions('inventory.manage')
  @ApiOperation({ summary: 'Create new brand' })
  @HttpCode(HttpStatus.CREATED)
  async createBrand(
    @CurrentUser() user: any,
    @Body() dto: CreateBrandDto,
  ) {
    return this.brandService.create(user.tenantId, dto);
  }

  // ==========================================================================
  // UNITS
  // ==========================================================================

  @Get('units')
  @RequirePermissions('inventory.view')
  @ApiOperation({ summary: 'List all units' })
  async findAllUnits(@CurrentUser() user: any) {
    return this.unitService.findAll(user.tenantId);
  }

  @Post('units')
  @RequirePermissions('inventory.manage')
  @ApiOperation({ summary: 'Create new unit' })
  @HttpCode(HttpStatus.CREATED)
  async createUnit(
    @CurrentUser() user: any,
    @Body() dto: CreateUnitDto,
  ) {
    return this.unitService.create(user.tenantId, dto);
  }

  // ==========================================================================
  // WAREHOUSES
  // ==========================================================================

  @Get('warehouses')
  @RequirePermissions('inventory.view')
  @ApiOperation({ summary: 'List all warehouses' })
  async findAllWarehouses(@CurrentUser() user: any) {
    return this.warehouseService.findAll(user.tenantId);
  }

  @Post('warehouses')
  @RequirePermissions('inventory.manage')
  @AuditLog('CREATE_WAREHOUSE', 'Warehouse')
  @ApiOperation({ summary: 'Create new warehouse' })
  @HttpCode(HttpStatus.CREATED)
  async createWarehouse(
    @CurrentUser() user: any,
    @Body() dto: CreateWarehouseDto,
  ) {
    return this.warehouseService.create(user.tenantId, dto);
  }

  @Put('warehouses/:id')
  @RequirePermissions('inventory.manage')
  @ApiOperation({ summary: 'Update warehouse' })
  async updateWarehouse(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: UpdateWarehouseDto,
  ) {
    return this.warehouseService.update(user.tenantId, id, dto);
  }

  @Delete('warehouses/:id')
  @RequirePermissions('inventory.manage')
  @ApiOperation({ summary: 'Delete warehouse' })
  @HttpCode(HttpStatus.OK)
  async deleteWarehouse(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.warehouseService.delete(user.tenantId, id);
  }

  // ==========================================================================
  // STOCK MANAGEMENT
  // ==========================================================================

  @Get('stock')
  @RequirePermissions('inventory.view')
  @ApiOperation({ summary: 'Get stock levels' })
  @ApiQuery({ name: 'warehouseId', required: false })
  @ApiQuery({ name: 'productId', required: false })
  @ApiQuery({ name: 'lowStock', required: false })
  async getStockLevels(
    @CurrentUser() user: any,
    @Query() query: StockQueryDto,
  ) {
    return this.stockService.getStockLevels(user.tenantId, query);
  }

  @Get('stock/:productId')
  @RequirePermissions('inventory.view')
  @ApiOperation({ summary: 'Get stock for a product' })
  async getProductStock(
    @CurrentUser() user: any,
    @Param('productId') productId: string,
  ) {
    return this.stockService.getProductStock(user.tenantId, productId);
  }

  @Get('stock/movements')
  @RequirePermissions('inventory.view')
  @ApiOperation({ summary: 'Get stock movements' })
  async getStockMovements(
    @CurrentUser() user: any,
    @Query('productId') productId?: string,
    @Query('warehouseId') warehouseId?: string,
    @Query('type') type?: string,
    @Query('skip') skip?: number,
    @Query('take') take?: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.stockService.getMovements(user.tenantId, {
      productId,
      warehouseId,
      type,
      skip: skip ? parseInt(String(skip)) : 0,
      take: take ? parseInt(String(take)) : 20,
      startDate,
      endDate,
    });
  }

  @Post('stock/movements')
  @RequirePermissions('inventory.manage')
  @AuditLog('STOCK_MOVEMENT', 'StockMovement')
  @ApiOperation({ summary: 'Create stock movement (in/out/adjustment)' })
  @HttpCode(HttpStatus.CREATED)
  async createStockMovement(
    @CurrentUser() user: any,
    @Body() dto: StockMovementDto,
  ) {
    return this.stockService.createMovement(user.tenantId, user.id, dto);
  }

  @Post('stock/transfer')
  @RequirePermissions('inventory.manage')
  @AuditLog('STOCK_TRANSFER', 'StockMovement')
  @ApiOperation({ summary: 'Transfer stock between warehouses' })
  @HttpCode(HttpStatus.CREATED)
  async transferStock(
    @CurrentUser() user: any,
    @Body() dto: StockTransferDto,
  ) {
    return this.stockService.transferStock(user.tenantId, user.id, dto);
  }

  @Post('stock/adjust')
  @RequirePermissions('inventory.manage')
  @AuditLog('STOCK_ADJUSTMENT', 'StockMovement')
  @ApiOperation({ summary: 'Adjust stock quantity' })
  @HttpCode(HttpStatus.CREATED)
  async adjustStock(
    @CurrentUser() user: any,
    @Body() dto: StockAdjustmentDto,
  ) {
    return this.stockService.adjustStock(user.tenantId, user.id, dto);
  }

  @Get('stock/low-stock')
  @RequirePermissions('inventory.view')
  @ApiOperation({ summary: 'Get low stock alerts' })
  async getLowStockAlerts(@CurrentUser() user: any) {
    return this.stockService.getLowStockAlerts(user.tenantId);
  }

  @Get('stock/expiring')
  @RequirePermissions('inventory.view')
  @ApiOperation({ summary: 'Get expiring stock' })
  @ApiQuery({ name: 'days', required: false })
  async getExpiringStock(
    @CurrentUser() user: any,
    @Query('days') days?: number,
  ) {
    return this.batchService.getExpiringBatches(user.tenantId, days || 30);
  }

  @Get('stock/value')
  @RequirePermissions('inventory.view')
  @ApiOperation({ summary: 'Get inventory valuation' })
  async getInventoryValue(@CurrentUser() user: any) {
    return this.stockService.getInventoryValue(user.tenantId);
  }

  // ==========================================================================
  // BATCHES
  // ==========================================================================

  @Get('batches')
  @RequirePermissions('inventory.view')
  @ApiOperation({ summary: 'List all batches' })
  async findAllBatches(
    @CurrentUser() user: any,
    @Query('productId') productId?: string,
  ) {
    return this.batchService.findAll(user.tenantId, productId);
  }

  @Post('batches')
  @RequirePermissions('inventory.manage')
  @AuditLog('CREATE_BATCH', 'Batch')
  @ApiOperation({ summary: 'Create new batch' })
  @HttpCode(HttpStatus.CREATED)
  async createBatch(
    @CurrentUser() user: any,
    @Body() dto: CreateBatchDto,
  ) {
    return this.batchService.create(user.tenantId, dto);
  }

  // ==========================================================================
  // SERIAL NUMBERS
  // ==========================================================================

  @Get('serial-numbers')
  @RequirePermissions('inventory.view')
  @ApiOperation({ summary: 'List serial numbers' })
  async findSerialNumbers(
    @CurrentUser() user: any,
    @Query('productId') productId?: string,
    @Query('status') status?: string,
  ) {
    return this.serialNumberService.findAll(user.tenantId, productId, status);
  }

  @Post('serial-numbers')
  @RequirePermissions('inventory.manage')
  @ApiOperation({ summary: 'Register serial numbers' })
  @HttpCode(HttpStatus.CREATED)
  async registerSerialNumbers(
    @CurrentUser() user: any,
    @Body() dto: { productId: string; serialNumbers: string[]; warehouseId?: string },
  ) {
    return this.serialNumberService.register(user.tenantId, dto);
  }

  // ==========================================================================
  // STOCK COUNTS
  // ==========================================================================

  @Get('stock-counts')
  @RequirePermissions('inventory.view')
  @ApiOperation({ summary: 'List stock counts' })
  async findAllStockCounts(
    @CurrentUser() user: any,
    @Query('warehouseId') warehouseId?: string,
    @Query('status') status?: string,
  ) {
    return this.stockCountService.findAll(user.tenantId, warehouseId, status);
  }

  @Post('stock-counts')
  @RequirePermissions('inventory.manage')
  @AuditLog('CREATE_STOCK_COUNT', 'StockCount')
  @ApiOperation({ summary: 'Create stock count' })
  @HttpCode(HttpStatus.CREATED)
  async createStockCount(
    @CurrentUser() user: any,
    @Body() dto: CreateStockCountDto,
  ) {
    return this.stockCountService.create(user.tenantId, user.id, dto);
  }

  @Put('stock-counts/:id')
  @RequirePermissions('inventory.manage')
  @ApiOperation({ summary: 'Update stock count' })
  async updateStockCount(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: UpdateStockCountDto,
  ) {
    return this.stockCountService.update(user.tenantId, id, dto);
  }

  @Post('stock-counts/:id/complete')
  @RequirePermissions('inventory.manage')
  @AuditLog('COMPLETE_STOCK_COUNT', 'StockCount')
  @ApiOperation({ summary: 'Complete stock count' })
  async completeStockCount(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.stockCountService.complete(user.tenantId, user.id, id);
  }

  @Post('stock-counts/:id/approve')
  @RequirePermissions('inventory.manage')
  @AuditLog('APPROVE_STOCK_COUNT', 'StockCount')
  @ApiOperation({ summary: 'Approve stock count' })
  async approveStockCount(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.stockCountService.approve(user.tenantId, user.id, id);
  }

  // ==========================================================================
  // DASHBOARD STATS
  // ==========================================================================

  @Get('stats')
  @RequirePermissions('inventory.view')
  @ApiOperation({ summary: 'Get inventory dashboard statistics' })
  async getStats(@CurrentUser() user: any) {
    return this.inventoryService.getDashboardStats(user.tenantId);
  }

  @Get('search')
  @RequirePermissions('inventory.view')
  @ApiOperation({ summary: 'Search products' })
  @ApiQuery({ name: 'q', required: true })
  async searchProducts(
    @CurrentUser() user: any,
    @Query('q') query: string,
  ) {
    return this.productService.search(user.tenantId, query);
  }
}