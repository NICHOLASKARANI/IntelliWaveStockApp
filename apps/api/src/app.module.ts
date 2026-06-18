import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
// CacheModule removed

import appConfig from './config/app.config';
import databaseConfig from './config/database.config';
import redisConfig from './config/redis.config';
import jwtConfig from './config/jwt.config';
import securityConfig from './config/security.config';
import aiConfig from './config/ai.config';
import paymentConfig from './config/payment.config';

import { CoreModule } from './core/core.module';
import { SharedModule } from './shared/shared.module';
import { AuthModule } from './modules/auth/auth.module';
import { TenantModule } from './modules/tenant/tenant.module';
import { UserModule } from './modules/user/user.module';
import { OrganizationModule } from './modules/organization/organization.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { PosModule } from './modules/pos/pos.module';
import { CrmModule } from './modules/crm/crm.module';
import { AccountingModule } from './modules/accounting/accounting.module';
import { HrmModule } from './modules/hrm/hrm.module';
import { ProcurementModule } from './modules/procurement/procurement.module';
import { PaymentModule } from './modules/payment/payment.module';
import { AiModule } from './modules/ai/ai.module';
import { EcommerceModule } from './modules/ecommerce/ecommerce.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { ReportModule } from './modules/report/report.module';
import { NotificationModule } from './modules/notification/notification.module';
import { WebhookModule } from './modules/webhook/webhook.module';
import { HealthModule } from './modules/health/health.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig, databaseConfig, redisConfig, jwtConfig, securityConfig, aiConfig, paymentConfig],
      envFilePath: ['.env', '.env.local'],
      cache: true,
    }),
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ throttlers: [{ ttl: 60000, limit: 100 }] }),
    }),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    // Memory cache disabled
    CoreModule,
    SharedModule,
    HealthModule,
    AuthModule,
    TenantModule,
    UserModule,
    OrganizationModule,
    InventoryModule,
    PosModule,
    CrmModule,
    AccountingModule,
    HrmModule,
    ProcurementModule,
    PaymentModule,
    AiModule,
    EcommerceModule,
    AnalyticsModule,
    ReportModule,
    NotificationModule,
    WebhookModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
