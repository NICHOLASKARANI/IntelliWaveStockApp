import { Module, Global } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR, APP_FILTER } from '@nestjs/core';
import { ThrottlerGuard } from '@nestjs/throttler';
import { SecurityService } from './security.service';
import { RateLimitGuard } from './guards/rate-limit.guard';
import { CsrfGuard } from './guards/csrf.guard';
import { SqlInjectionGuard } from './guards/sql-injection.guard';
import { XssGuard } from './guards/xss.guard';
import { SecurityHeadersInterceptor } from './interceptors/security-headers.interceptor';
import { SanitizeInterceptor } from './interceptors/sanitize.interceptor';
import { AuditService } from './audit.service';
import { EncryptionService } from './encryption.service';
import { SecretsService } from './secrets.service';
import { WafService } from './waf.service';

@Global()
@Module({
  providers: [
    SecurityService,
    EncryptionService,
    SecretsService,
    AuditService,
    WafService,
    {
      provide: APP_GUARD,
      useClass: RateLimitGuard,
    },
    {
      provide: APP_GUARD,
      useClass: CsrfGuard,
    },
    {
      provide: APP_GUARD,
      useClass: SqlInjectionGuard,
    },
    {
      provide: APP_GUARD,
      useClass: XssGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: SecurityHeadersInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: SanitizeInterceptor,
    },
  ],
  exports: [
    SecurityService,
    EncryptionService,
    SecretsService,
    AuditService,
  ],
})
export class SecurityModule {}