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
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery, ApiConsumes } from '@nestjs/swagger';
import { RolesGuard } from '@core/guards/roles.guard';
import { PermissionsGuard } from '@core/guards/permissions.guard';
import { TenantGuard } from '@core/guards/tenant.guard';
import { RequirePermissions } from '@core/decorators/permissions.decorator';
import { CurrentUser } from '@core/decorators/current-user.decorator';
import { AuditLog } from '@core/decorators/audit-log.decorator';
import { CrmService } from './crm.service';
import { CustomerService } from './services/customer.service';
import { LeadService } from './services/lead.service';
import { OpportunityService } from './services/opportunity.service';
import { LoyaltyService } from './services/loyalty.service';
import {
  CreateCustomerDto,
  UpdateCustomerDto,
  CreateLeadDto,
  UpdateLeadDto,
  ConvertLeadDto,
  CreateOpportunityDto,
  UpdateOpportunityDto,
  CreateLoyaltyProgramDto,
  UpdateLoyaltyProgramDto,
  RedeemPointsDto,
  CustomerQueryDto,
  LeadQueryDto,
} from './dto/crm.dto';

@ApiTags('CRM')
@Controller('crm')
@UseGuards(TenantGuard, RolesGuard, PermissionsGuard)
@ApiBearerAuth('JWT-auth')
export class CrmController {
  constructor(
    private readonly crmService: CrmService,
    private readonly customerService: CustomerService,
    private readonly leadService: LeadService,
    private readonly opportunityService: OpportunityService,
    private readonly loyaltyService: LoyaltyService,
  ) {}

  // ==========================================================================
  // CUSTOMERS
  // ==========================================================================

  @Get('customers')
  @RequirePermissions('customers.view')
  @ApiOperation({ summary: 'List all customers' })
  @ApiQuery({ name: 'skip', required: false })
  @ApiQuery({ name: 'take', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'group', required: false })
  @ApiQuery({ name: 'isActive', required: false })
  @ApiQuery({ name: 'sortBy', required: false })
  async findAllCustomers(
    @CurrentUser() user: any,
    @Query() query: CustomerQueryDto,
  ) {
    return this.customerService.findAll(user.tenantId, query);
  }

  @Get('customers/:id')
  @RequirePermissions('customers.view')
  @ApiOperation({ summary: 'Get customer by ID' })
  async findCustomerById(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.customerService.findById(user.tenantId, id);
  }

  @Post('customers')
  @RequirePermissions('customers.manage')
  @AuditLog('CREATE_CUSTOMER', 'Customer')
  @ApiOperation({ summary: 'Create new customer' })
  @HttpCode(HttpStatus.CREATED)
  async createCustomer(
    @CurrentUser() user: any,
    @Body() dto: CreateCustomerDto,
  ) {
    return this.customerService.create(user.tenantId, user.id, dto);
  }

  @Put('customers/:id')
  @RequirePermissions('customers.manage')
  @AuditLog('UPDATE_CUSTOMER', 'Customer')
  @ApiOperation({ summary: 'Update customer' })
  async updateCustomer(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: UpdateCustomerDto,
  ) {
    return this.customerService.update(user.tenantId, id, dto);
  }

  @Delete('customers/:id')
  @RequirePermissions('customers.manage')
  @AuditLog('DELETE_CUSTOMER', 'Customer')
  @ApiOperation({ summary: 'Delete customer' })
  @HttpCode(HttpStatus.OK)
  async deleteCustomer(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.customerService.delete(user.tenantId, id);
  }

  @Get('customers/:id/sales')
  @RequirePermissions('customers.view')
  @ApiOperation({ summary: 'Get customer purchase history' })
  async getCustomerSales(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Query('skip') skip?: number,
    @Query('take') take?: number,
  ) {
    return this.customerService.getPurchaseHistory(user.tenantId, id, { skip, take });
  }

  @Get('customers/:id/transactions')
  @RequirePermissions('customers.view')
  @ApiOperation({ summary: 'Get customer transactions' })
  async getCustomerTransactions(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Query('skip') skip?: number,
    @Query('take') take?: number,
  ) {
    return this.customerService.getTransactions(user.tenantId, id, { skip, take });
  }

  @Post('customers/import')
  @RequirePermissions('customers.manage')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({ summary: 'Import customers from CSV' })
  async importCustomers(
    @CurrentUser() user: any,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.customerService.importFromFile(user.tenantId, user.id, file);
  }

  @Get('customers/export')
  @RequirePermissions('customers.view')
  @ApiOperation({ summary: 'Export customers to CSV' })
  async exportCustomers(
    @CurrentUser() user: any,
    @Query() query: CustomerQueryDto,
  ) {
    return this.customerService.exportToFile(user.tenantId, query);
  }

  @Get('customers/groups')
  @RequirePermissions('customers.view')
  @ApiOperation({ summary: 'Get customer groups' })
  async getCustomerGroups(@CurrentUser() user: any) {
    return this.customerService.getGroups(user.tenantId);
  }

  @Get('customers/stats')
  @RequirePermissions('customers.view')
  @ApiOperation({ summary: 'Get customer statistics' })
  async getCustomerStats(@CurrentUser() user: any) {
    return this.customerService.getStats(user.tenantId);
  }

  // ==========================================================================
  // LEADS
  // ==========================================================================

  @Get('leads')
  @RequirePermissions('customers.view')
  @ApiOperation({ summary: 'List all leads' })
  @ApiQuery({ name: 'skip', required: false })
  @ApiQuery({ name: 'take', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'source', required: false })
  @ApiQuery({ name: 'assignedToId', required: false })
  async findAllLeads(
    @CurrentUser() user: any,
    @Query() query: LeadQueryDto,
  ) {
    return this.leadService.findAll(user.tenantId, query);
  }

  @Get('leads/:id')
  @RequirePermissions('customers.view')
  @ApiOperation({ summary: 'Get lead by ID' })
  async findLeadById(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.leadService.findById(user.tenantId, id);
  }

  @Post('leads')
  @RequirePermissions('customers.manage')
  @AuditLog('CREATE_LEAD', 'Lead')
  @ApiOperation({ summary: 'Create new lead' })
  @HttpCode(HttpStatus.CREATED)
  async createLead(
    @CurrentUser() user: any,
    @Body() dto: CreateLeadDto,
  ) {
    return this.leadService.create(user.tenantId, user.id, dto);
  }

  @Put('leads/:id')
  @RequirePermissions('customers.manage')
  @AuditLog('UPDATE_LEAD', 'Lead')
  @ApiOperation({ summary: 'Update lead' })
  async updateLead(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: UpdateLeadDto,
  ) {
    return this.leadService.update(user.tenantId, id, dto);
  }

  @Delete('leads/:id')
  @RequirePermissions('customers.manage')
  @AuditLog('DELETE_LEAD', 'Lead')
  @ApiOperation({ summary: 'Delete lead' })
  @HttpCode(HttpStatus.OK)
  async deleteLead(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.leadService.delete(user.tenantId, id);
  }

  @Post('leads/:id/convert')
  @RequirePermissions('customers.manage')
  @AuditLog('CONVERT_LEAD', 'Lead')
  @ApiOperation({ summary: 'Convert lead to customer' })
  @HttpCode(HttpStatus.CREATED)
  async convertLead(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: ConvertLeadDto,
  ) {
    return this.leadService.convertToCustomer(user.tenantId, user.id, id, dto);
  }

  @Post('leads/:id/assign')
  @RequirePermissions('customers.manage')
  @AuditLog('ASSIGN_LEAD', 'Lead')
  @ApiOperation({ summary: 'Assign lead to user' })
  async assignLead(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body('userId') assignToUserId: string,
  ) {
    return this.leadService.assign(user.tenantId, id, assignToUserId);
  }

  @Get('leads/sources')
  @RequirePermissions('customers.view')
  @ApiOperation({ summary: 'Get lead sources' })
  async getLeadSources(@CurrentUser() user: any) {
    return this.leadService.getSources(user.tenantId);
  }

  // ==========================================================================
  // OPPORTUNITIES (DEALS)
  // ==========================================================================

  @Get('opportunities')
  @RequirePermissions('customers.view')
  @ApiOperation({ summary: 'List all opportunities' })
  @ApiQuery({ name: 'skip', required: false })
  @ApiQuery({ name: 'take', required: false })
  @ApiQuery({ name: 'stage', required: false })
  @ApiQuery({ name: 'customerId', required: false })
  async findAllOpportunities(
    @CurrentUser() user: any,
    @Query('skip') skip?: number,
    @Query('take') take?: number,
    @Query('stage') stage?: string,
    @Query('customerId') customerId?: string,
  ) {
    return this.opportunityService.findAll(user.tenantId, { skip, take, stage, customerId });
  }

  @Get('opportunities/pipeline')
  @RequirePermissions('customers.view')
  @ApiOperation({ summary: 'Get opportunity pipeline (Kanban)' })
  async getPipeline(@CurrentUser() user: any) {
    return this.opportunityService.getPipeline(user.tenantId);
  }

  @Post('opportunities')
  @RequirePermissions('customers.manage')
  @AuditLog('CREATE_OPPORTUNITY', 'Opportunity')
  @ApiOperation({ summary: 'Create new opportunity' })
  @HttpCode(HttpStatus.CREATED)
  async createOpportunity(
    @CurrentUser() user: any,
    @Body() dto: CreateOpportunityDto,
  ) {
    return this.opportunityService.create(user.tenantId, dto);
  }

  @Put('opportunities/:id')
  @RequirePermissions('customers.manage')
  @ApiOperation({ summary: 'Update opportunity' })
  async updateOpportunity(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: UpdateOpportunityDto,
  ) {
    return this.opportunityService.update(user.tenantId, id, dto);
  }

  @Post('opportunities/:id/move')
  @RequirePermissions('customers.manage')
  @ApiOperation({ summary: 'Move opportunity to another stage' })
  async moveOpportunity(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body('stage') stage: string,
  ) {
    return this.opportunityService.moveStage(user.tenantId, id, stage);
  }

  @Post('opportunities/:id/win')
  @RequirePermissions('customers.manage')
  @AuditLog('WIN_OPPORTUNITY', 'Opportunity')
  @ApiOperation({ summary: 'Mark opportunity as won' })
  async winOpportunity(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.opportunityService.markWon(user.tenantId, id);
  }

  @Post('opportunities/:id/lose')
  @RequirePermissions('customers.manage')
  @AuditLog('LOSE_OPPORTUNITY', 'Opportunity')
  @ApiOperation({ summary: 'Mark opportunity as lost' })
  async loseOpportunity(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body('reason') reason?: string,
  ) {
    return this.opportunityService.markLost(user.tenantId, id, reason);
  }

  // ==========================================================================
  // LOYALTY PROGRAMS
  // ==========================================================================

  @Get('loyalty-programs')
  @RequirePermissions('customers.view')
  @ApiOperation({ summary: 'List loyalty programs' })
  async findAllLoyaltyPrograms(@CurrentUser() user: any) {
    return this.loyaltyService.findAll(user.tenantId);
  }

  @Post('loyalty-programs')
  @RequirePermissions('customers.manage')
  @AuditLog('CREATE_LOYALTY_PROGRAM', 'LoyaltyProgram')
  @ApiOperation({ summary: 'Create loyalty program' })
  @HttpCode(HttpStatus.CREATED)
  async createLoyaltyProgram(
    @CurrentUser() user: any,
    @Body() dto: CreateLoyaltyProgramDto,
  ) {
    return this.loyaltyService.create(user.tenantId, dto);
  }

  @Put('loyalty-programs/:id')
  @RequirePermissions('customers.manage')
  @ApiOperation({ summary: 'Update loyalty program' })
  async updateLoyaltyProgram(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: UpdateLoyaltyProgramDto,
  ) {
    return this.loyaltyService.update(user.tenantId, id, dto);
  }

  @Delete('loyalty-programs/:id')
  @RequirePermissions('customers.manage')
  @ApiOperation({ summary: 'Delete loyalty program' })
  @HttpCode(HttpStatus.OK)
  async deleteLoyaltyProgram(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.loyaltyService.delete(user.tenantId, id);
  }

  @Post('loyalty/redeem')
  @RequirePermissions('customers.manage')
  @AuditLog('REDEEM_POINTS', 'LoyaltyTransaction')
  @ApiOperation({ summary: 'Redeem loyalty points' })
  async redeemPoints(
    @CurrentUser() user: any,
    @Body() dto: RedeemPointsDto,
  ) {
    return this.loyaltyService.redeemPoints(user.tenantId, user.id, dto);
  }

  @Get('loyalty/transactions')
  @RequirePermissions('customers.view')
  @ApiOperation({ summary: 'Get loyalty transactions' })
  async getLoyaltyTransactions(
    @CurrentUser() user: any,
    @Query('customerId') customerId?: string,
    @Query('skip') skip?: number,
    @Query('take') take?: number,
  ) {
    return this.loyaltyService.getTransactions(user.tenantId, customerId, { skip, take });
  }

  // ==========================================================================
  // DASHBOARD
  // ==========================================================================

  @Get('stats')
  @RequirePermissions('customers.view')
  @ApiOperation({ summary: 'Get CRM dashboard statistics' })
  async getStats(@CurrentUser() user: any) {
    return this.crmService.getDashboardStats(user.tenantId);
  }
}