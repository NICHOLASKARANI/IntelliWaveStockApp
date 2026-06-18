import { Module } from '@nestjs/common';
import { EcommerceController } from './ecommerce.controller';
import { EcommerceService } from './ecommerce.service';
import { StoreService } from './services/store.service';
import { OnlineOrderService } from './services/online-order.service';
import { MarketplaceService } from './services/marketplace.service';
import { WhatsAppOrderService } from './services/whatsapp-order.service';
import { QROrderService } from './services/qr-order.service';
import { StoreCustomizationService } from './services/store-customization.service';
import { ShippingService } from './services/shipping.service';
import { InventoryModule } from '../inventory/inventory.module';

@Module({
  imports: [InventoryModule],
  controllers: [EcommerceController],
  providers: [
    EcommerceService,
    StoreService,
    OnlineOrderService,
    MarketplaceService,
    WhatsAppOrderService,
    QROrderService,
    StoreCustomizationService,
    ShippingService,
  ],
  exports: [EcommerceService, StoreService, OnlineOrderService],
})
export class EcommerceModule {}
