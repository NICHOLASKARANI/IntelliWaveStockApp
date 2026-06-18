import { Module } from '@nestjs/common';
import { TenantController } from './tenant.controller';
import { TenantService } from './tenant.service';
import { TenantGuard } from '@core/guards/tenant.guard';
import { TenantMiddleware } from '@core/middleware/tenant.middleware';

@Module({
  controllers: [TenantController],
  providers: [TenantService, TenantGuard, TenantMiddleware],
  exports: [TenantService, TenantGuard],
})
export class TenantModule {}