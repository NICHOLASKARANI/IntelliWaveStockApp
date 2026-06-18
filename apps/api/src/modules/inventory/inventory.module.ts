import { Module } from '@nestjs/common';
import { InventoryController } from './inventory.controller';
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

@Module({
  controllers: [InventoryController],
  providers: [
    InventoryService,
    ProductService,
    CategoryService,
    WarehouseService,
    StockService,
    BatchService,
    SerialNumberService,
    StockCountService,
    BrandService,
    UnitService,
  ],
  exports: [
    InventoryService,
    ProductService,
    StockService,
    WarehouseService,
  ],
})
export class InventoryModule {}