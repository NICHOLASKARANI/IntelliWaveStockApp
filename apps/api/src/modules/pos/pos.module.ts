import { Module } from '@nestjs/common';
import { PosController } from './pos.controller';
import { PosService } from './pos.service';
import { SaleService } from './services/sale.service';
import { CashRegisterService } from './services/cash-register.service';
import { ReceiptService } from './services/receipt.service';
import { DiscountService } from './services/discount.service';
import { PaymentProcessorService } from './services/payment-processor.service';
import { InventoryModule } from '../inventory/inventory.module';

@Module({
  imports: [InventoryModule],
  controllers: [PosController],
  providers: [
    PosService,
    SaleService,
    CashRegisterService,
    ReceiptService,
    DiscountService,
    PaymentProcessorService,
  ],
  exports: [PosService, SaleService, PaymentProcessorService],
})
export class PosModule {}
