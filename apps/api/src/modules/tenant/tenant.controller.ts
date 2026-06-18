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
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { TenantService } from './tenant.service';
import { RolesGuard } from '@core/guards/roles.guard';
import { PermissionsGuard } from '@core/guards/permissions.guard';
import { Roles } from '@core/decorators/roles.decorator';
import { RequirePermissions } from '@core/decorators/permissions.decorator';
import { CurrentUser } from '@core/decorators/current-user.decorator';
import { CurrentTenant } from '@core/decorators/current-tenant.decorator';
import { AuditLog } from '@core/decorators/audit-log.decorator';

import {
  CreateTenantDto,
  UpdateTenantDto,
  TenantSettingsDto,
  TenantBillingDto,
  TenantQueryDto,
} from './dto/tenant.dto';

@ApiTags('Tenants')
@Controller('tenants')
@UseGuards(RolesGuard, PermissionsGuard)
export class TenantController {
  constructor(private readonly tenantService: TenantService) {}

  // ==========================================================================
  // TENANT CRUD (Super Admin Only)
  // ==========================================================================

  @Get()
  @Roles('SUPER_ADMIN')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'List all tenants (Super Admin)' })
  @ApiQuery({ name: 'skip', required: false, type: Number })
  @ApiQuery({ name: 'take', required: false, type: Number })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'tier', required: false, enum: ['FREE', 'STARTER', 'PROFESSIONAL', 'ENTERPRISE', 'UNLIMITED'] })
  @ApiQuery({ name: 'status', required: false, enum: ['ACTIVE', 'SUSPENDED', 'TRIAL', 'CANCELLED', 'EXPIRED'] })
  async findAll(@Query() query: TenantQueryDto) {
    return this.tenantService.findAll(query);
  }

  @Get(':id')
  @Roles('SUPER_ADMIN')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Get tenant by ID (Super Admin)' })
  async findById(@Param('id') id: string) {
    return this.tenantService.findById(id);
  }

  @Post()
  @Roles('SUPER_ADMIN')
  @AuditLog('CREATE_TENANT', 'Tenant')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Create new tenant (Super Admin)' })
  @ApiResponse({ status: 201, description: 'Tenant created' })
  @ApiResponse({ status: 409, description: 'Tenant already exists' })
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateTenantDto) {
    return this.tenantService.create(dto);
  }

  @Put(':id')
  @Roles('SUPER_ADMIN')
  @AuditLog('UPDATE_TENANT', 'Tenant')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Update tenant (Super Admin)' })
  async update(@Param('id') id: string, @Body() dto: UpdateTenantDto) {
    return this.tenantService.update(id, dto);
  }

  @Delete(':id')
  @Roles('SUPER_ADMIN')
  @AuditLog('DELETE_TENANT', 'Tenant')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Delete tenant (Super Admin)' })
  @HttpCode(HttpStatus.OK)
  async delete(@Param('id') id: string) {
    return this.tenantService.delete(id);
  }

  @Post(':id/restore')
  @Roles('SUPER_ADMIN')
  @AuditLog('RESTORE_TENANT', 'Tenant')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Restore deleted tenant (Super Admin)' })
  async restore(@Param('id') id: string) {
    return this.tenantService.restore(id);
  }

  // ==========================================================================
  // TENANT SETTINGS
  // ==========================================================================

  @Get(':id/settings')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Get tenant settings' })
  async getSettings(@Param('id') id: string, @CurrentUser() user: any) {
    // Users can only view their own tenant settings
    if (user.role !== 'SUPER_ADMIN' && user.tenantId !== id) {
      throw new Error('Access denied');
    }
    return this.tenantService.getSettings(id);
  }

  @Put(':id/settings')
  @Roles('SUPER_ADMIN', 'TENANT_ADMIN')
  @AuditLog('UPDATE_TENANT_SETTINGS', 'Tenant')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Update tenant settings' })
  async updateSettings(
    @Param('id') id: string,
    @Body() dto: TenantSettingsDto,
    @CurrentUser() user: any,
  ) {
    if (user.role !== 'SUPER_ADMIN' && user.tenantId !== id) {
      throw new Error('Access denied');
    }
    return this.tenantService.updateSettings(id, dto);
  }

  @Get(':id/features')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Get tenant feature flags' })
  async getFeatures(@Param('id') id: string) {
    return this.tenantService.getFeatureFlags(id);
  }

  // ==========================================================================
  // SUBSCRIPTION & BILLING
  // ==========================================================================

  @Get(':id/subscription')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Get tenant subscription' })
  async getSubscription(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    if (user.role !== 'SUPER_ADMIN' && user.tenantId !== id) {
      throw new Error('Access denied');
    }
    return this.tenantService.getSubscription(id);
  }

  @Put(':id/subscription')
  @Roles('SUPER_ADMIN')
  @AuditLog('UPDATE_SUBSCRIPTION', 'Tenant')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Update tenant subscription' })
  async updateSubscription(
    @Param('id') id: string,
    @Body() dto: TenantBillingDto,
  ) {
    return this.tenantService.updateSubscription(id, dto);
  }

  @Get(':id/billing-history')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Get tenant billing history' })
  async getBillingHistory(
    @Param('id') id: string,
    @Query('skip') skip?: number,
    @Query('take') take?: number,
  ) {
    return this.tenantService.getBillingHistory(id, { skip, take });
  }

  @Get(':id/usage')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Get tenant usage statistics' })
  async getUsageStats(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    if (user.role !== 'SUPER_ADMIN' && user.tenantId !== id) {
      throw new Error('Access denied');
    }
    return this.tenantService.getUsageStats(id);
  }

  // ==========================================================================
  // DATA EXPORT
  // ==========================================================================

  @Post(':id/export')
  @Roles('SUPER_ADMIN', 'TENANT_ADMIN')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Export tenant data' })
  async exportData(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    if (user.role !== 'SUPER_ADMIN' && user.tenantId !== id) {
      throw new Error('Access denied');
    }
    return this.tenantService.exportTenantData(id);
  }
}
