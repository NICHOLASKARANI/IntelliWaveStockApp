import {
  Controller, Get, Post, Put, Delete, Body, Param, Query,
  UseGuards, HttpCode, HttpStatus, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery, ApiConsumes } from '@nestjs/swagger';
import { RolesGuard } from '@core/guards/roles.guard';
import { PermissionsGuard } from '@core/guards/permissions.guard';
import { TenantGuard } from '@core/guards/tenant.guard';
import { RequirePermissions } from '@core/decorators/permissions.decorator';
import { CurrentUser } from '@core/decorators/current-user.decorator';
import { AuditLog } from '@core/decorators/audit-log.decorator';
import { Public } from '@core/decorators/public.decorator';
import { EcommerceService } from './ecommerce.service';
import { StoreService } from './services/store.service';
import { OnlineOrderService } from './services/online-order.service';
import { MarketplaceService } from './services/marketplace.service';
import { WhatsAppOrderService } from './services/whatsapp-order.service';
import { QROrderService } from './services/qr-order.service';
import { StoreCustomizationService } from './services/store-customization.service';
import { ShippingService } from './services/shipping.service';

@ApiTags('E-Commerce')
@Controller('ecommerce')
@UseGuards(TenantGuard, RolesGuard, PermissionsGuard)
@ApiBearerAuth('JWT-auth')
export class EcommerceController {
  constructor(
    private readonly ecommerceService: EcommerceService,
    private readonly storeService: StoreService,
    private readonly onlineOrderService: OnlineOrderService,
    private readonly marketplaceService: MarketplaceService,
    private readonly whatsappOrderService: WhatsAppOrderService,
    private readonly qrOrderService: QROrderService,
    private readonly customizationService: StoreCustomizationService,
    private readonly shippingService: ShippingService,
  ) {}

  // ==========================================================================
  // STORE MANAGEMENT
  // ==========================================================================

  @Get('stores')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'List all stores' })
  async findAllStores(@CurrentUser() user: any) {
    return this.storeService.findAll(user.tenantId);
  }

  @Get('stores/:id')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'Get store by ID' })
  async findStoreById(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.storeService.findById(user.tenantId, id);
  }

  @Post('stores')
  @RequirePermissions('ecommerce.manage')
  @AuditLog('CREATE_STORE', 'OnlineStore')
  @ApiOperation({ summary: 'Create new online store' })
  @HttpCode(HttpStatus.CREATED)
  async createStore(
    @CurrentUser() user: any,
    @Body() body: { name: string; slug: string; description?: string; domain?: string },
  ) {
    return this.storeService.create(user.tenantId, body);
  }

  @Put('stores/:id')
  @RequirePermissions('ecommerce.manage')
  @AuditLog('UPDATE_STORE', 'OnlineStore')
  @ApiOperation({ summary: 'Update store' })
  async updateStore(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.storeService.update(user.tenantId, id, body);
  }

  @Delete('stores/:id')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'Delete store' })
  @HttpCode(HttpStatus.OK)
  async deleteStore(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.storeService.delete(user.tenantId, id);
  }

  @Post('stores/:id/publish')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'Publish store' })
  async publishStore(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.storeService.publish(user.tenantId, id);
  }

  @Post('stores/:id/unpublish')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'Unpublish store' })
  async unpublishStore(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.storeService.unpublish(user.tenantId, id);
  }

  // ==========================================================================
  // STORE PRODUCTS
  // ==========================================================================

  @Get('stores/:id/products')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'List store products' })
  async findStoreProducts(
    @CurrentUser() user: any,
    @Param('id') storeId: string,
    @Query('skip') skip?: number,
    @Query('take') take?: number,
  ) {
    return this.storeService.getProducts(user.tenantId, storeId, { skip, take });
  }

  @Post('stores/:id/products')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'Add products to store' })
  @HttpCode(HttpStatus.CREATED)
  async addProductsToStore(
    @CurrentUser() user: any,
    @Param('id') storeId: string,
    @Body() body: { productIds: string[] },
  ) {
    return this.storeService.addProducts(user.tenantId, storeId, body.productIds);
  }

  @Delete('stores/:id/products/:productId')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'Remove product from store' })
  @HttpCode(HttpStatus.OK)
  async removeProductFromStore(
    @CurrentUser() user: any,
    @Param('id') storeId: string,
    @Param('productId') productId: string,
  ) {
    return this.storeService.removeProduct(user.tenantId, storeId, productId);
  }

  // ==========================================================================
  // STORE CUSTOMIZATION
  // ==========================================================================

  @Get('stores/:id/theme')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'Get store theme' })
  async getStoreTheme(
    @CurrentUser() user: any,
    @Param('id') storeId: string,
  ) {
    return this.customizationService.getTheme(user.tenantId, storeId);
  }

  @Put('stores/:id/theme')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'Update store theme' })
  async updateStoreTheme(
    @CurrentUser() user: any,
    @Param('id') storeId: string,
    @Body() theme: any,
  ) {
    return this.customizationService.updateTheme(user.tenantId, storeId, theme);
  }

  @Post('stores/:id/logo')
  @RequirePermissions('ecommerce.manage')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('logo'))
  @ApiOperation({ summary: 'Upload store logo' })
  async uploadStoreLogo(
    @CurrentUser() user: any,
    @Param('id') storeId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.customizationService.uploadLogo(user.tenantId, storeId, file);
  }

  @Post('stores/:id/banner')
  @RequirePermissions('ecommerce.manage')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('banner'))
  @ApiOperation({ summary: 'Upload store banner' })
  async uploadStoreBanner(
    @CurrentUser() user: any,
    @Param('id') storeId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.customizationService.uploadBanner(user.tenantId, storeId, file);
  }

  // ==========================================================================
  // ONLINE ORDERS
  // ==========================================================================

  @Get('orders')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'List online orders' })
  @ApiQuery({ name: 'skip', required: false })
  @ApiQuery({ name: 'take', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'storeId', required: false })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async findAllOrders(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.onlineOrderService.findAll(user.tenantId, query);
  }

  @Get('orders/:id')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'Get order by ID' })
  async findOrderById(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.onlineOrderService.findById(user.tenantId, id);
  }

  @Put('orders/:id/status')
  @RequirePermissions('ecommerce.manage')
  @AuditLog('UPDATE_ORDER_STATUS', 'OnlineOrder')
  @ApiOperation({ summary: 'Update order status' })
  async updateOrderStatus(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() body: { status: string; notes?: string },
  ) {
    return this.onlineOrderService.updateStatus(user.tenantId, id, body.status, body.notes);
  }

  @Post('orders/:id/accept')
  @RequirePermissions('ecommerce.manage')
  @AuditLog('ACCEPT_ORDER', 'OnlineOrder')
  @ApiOperation({ summary: 'Accept order' })
  async acceptOrder(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.onlineOrderService.accept(user.tenantId, user.id, id);
  }

  @Post('orders/:id/reject')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'Reject order' })
  async rejectOrder(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body('reason') reason?: string,
  ) {
    return this.onlineOrderService.reject(user.tenantId, id, reason);
  }

  @Post('orders/:id/ship')
  @RequirePermissions('ecommerce.manage')
  @AuditLog('SHIP_ORDER', 'OnlineOrder')
  @ApiOperation({ summary: 'Mark order as shipped' })
  async shipOrder(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() body: { trackingNumber?: string; carrier?: string },
  ) {
    return this.onlineOrderService.ship(user.tenantId, id, body);
  }

  @Post('orders/:id/deliver')
  @RequirePermissions('ecommerce.manage')
  @AuditLog('DELIVER_ORDER', 'OnlineOrder')
  @ApiOperation({ summary: 'Mark order as delivered' })
  async deliverOrder(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.onlineOrderService.deliver(user.tenantId, id);
  }

  @Post('orders/:id/cancel')
  @RequirePermissions('ecommerce.manage')
  @AuditLog('CANCEL_ORDER', 'OnlineOrder')
  @ApiOperation({ summary: 'Cancel order' })
  async cancelOrder(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body('reason') reason?: string,
  ) {
    return this.onlineOrderService.cancel(user.tenantId, id, reason);
  }

  // ==========================================================================
  // PUBLIC STORE API (For Customer-Facing Storefront)
  // ==========================================================================

  @Public()
  @Get('public/store/:slug')
  @ApiOperation({ summary: 'Get public store by slug' })
  async getPublicStore(@Param('slug') slug: string) {
    return this.storeService.getPublicStore(slug);
  }

  @Public()
  @Get('public/store/:slug/products')
  @ApiOperation({ summary: 'Get public store products' })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'skip', required: false })
  @ApiQuery({ name: 'take', required: false })
  async getPublicStoreProducts(
    @Param('slug') slug: string,
    @Query() query: any,
  ) {
    return this.storeService.getPublicProducts(slug, query);
  }

  @Public()
  @Get('public/store/:slug/product/:productId')
  @ApiOperation({ summary: 'Get public product details' })
  async getPublicProduct(
    @Param('slug') slug: string,
    @Param('productId') productId: string,
  ) {
    return this.storeService.getPublicProduct(slug, productId);
  }

  @Public()
  @Post('public/store/:slug/order')
  @ApiOperation({ summary: 'Place order from public store' })
  @HttpCode(HttpStatus.CREATED)
  async placePublicOrder(
    @Param('slug') slug: string,
    @Body() body: any,
  ) {
    return this.onlineOrderService.placePublicOrder(slug, body);
  }

  // ==========================================================================
  // WHATSAPP ORDERS
  // ==========================================================================

  @Post('whatsapp/setup')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'Setup WhatsApp ordering' })
  async setupWhatsApp(
    @CurrentUser() user: any,
    @Body() body: { phoneNumber: string; catalogName?: string },
  ) {
    return this.whatsappOrderService.setup(user.tenantId, body);
  }

  @Get('whatsapp/config')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'Get WhatsApp configuration' })
  async getWhatsAppConfig(@CurrentUser() user: any) {
    return this.whatsappOrderService.getConfig(user.tenantId);
  }

  @Public()
  @Post('whatsapp/webhook')
  @ApiOperation({ summary: 'WhatsApp webhook (Twilio/WhatsApp Cloud API)' })
  @HttpCode(HttpStatus.OK)
  async whatsappWebhook(@Body() body: any) {
    return this.whatsappOrderService.handleWebhook(body);
  }

  @Public()
  @Get('whatsapp/webhook')
  @ApiOperation({ summary: 'WhatsApp webhook verification' })
  async whatsappVerify(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') challenge: string,
  ) {
    return this.whatsappOrderService.verifyWebhook(mode, token, challenge);
  }

  // ==========================================================================
  // QR ORDERING
  // ==========================================================================

  @Post('qr/generate')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'Generate QR code for ordering' })
  async generateQR(
    @CurrentUser() user: any,
    @Body() body: { type: string; tableId?: string; storeId?: string },
  ) {
    return this.qrOrderService.generateQR(user.tenantId, body);
  }

  @Get('qr/codes')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'List all QR codes' })
  async listQRCodes(@CurrentUser() user: any) {
    return this.qrOrderService.findAll(user.tenantId);
  }

  @Public()
  @Get('qr/:code')
  @ApiOperation({ summary: 'Get QR code menu (public)' })
  async getQRMenu(@Param('code') code: string) {
    return this.qrOrderService.getMenu(code);
  }

  @Public()
  @Post('qr/:code/order')
  @ApiOperation({ summary: 'Place order via QR code (public)' })
  @HttpCode(HttpStatus.CREATED)
  async placeQROrder(
    @Param('code') code: string,
    @Body() body: any,
  ) {
    return this.qrOrderService.placeOrder(code, body);
  }

  // ==========================================================================
  // MARKETPLACE INTEGRATIONS
  // ==========================================================================

  @Get('marketplace/integrations')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'List marketplace integrations' })
  async listIntegrations(@CurrentUser() user: any) {
    return this.marketplaceService.getIntegrations(user.tenantId);
  }

  @Post('marketplace/integrations')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'Add marketplace integration' })
  @HttpCode(HttpStatus.CREATED)
  async addIntegration(
    @CurrentUser() user: any,
    @Body() body: { provider: string; config: any },
  ) {
    return this.marketplaceService.addIntegration(user.tenantId, body.provider, body.config);
  }

  @Delete('marketplace/integrations/:id')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'Remove marketplace integration' })
  @HttpCode(HttpStatus.OK)
  async removeIntegration(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.marketplaceService.removeIntegration(user.tenantId, id);
  }

  @Post('marketplace/sync/:provider')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'Sync products to marketplace' })
  async syncToMarketplace(
    @CurrentUser() user: any,
    @Param('provider') provider: string,
    @Body() body: { productIds?: string[] },
  ) {
    return this.marketplaceService.syncProducts(user.tenantId, provider, body.productIds);
  }

  @Get('marketplace/orders/:provider')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'Get marketplace orders' })
  async getMarketplaceOrders(
    @CurrentUser() user: any,
    @Param('provider') provider: string,
    @Query('skip') skip?: number,
    @Query('take') take?: number,
  ) {
    return this.marketplaceService.getOrders(user.tenantId, provider, { skip, take });
  }

  // ==========================================================================
  // SHIPPING
  // ==========================================================================

  @Get('shipping/methods')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'Get shipping methods' })
  async getShippingMethods(@CurrentUser() user: any) {
    return this.shippingService.getMethods(user.tenantId);
  }

  @Post('shipping/methods')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'Create shipping method' })
  @HttpCode(HttpStatus.CREATED)
  async createShippingMethod(
    @CurrentUser() user: any,
    @Body() body: { name: string; price: number; description?: string; estimatedDays?: number },
  ) {
    return this.shippingService.createMethod(user.tenantId, body);
  }

  @Get('shipping/zones')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'Get shipping zones' })
  async getShippingZones(@CurrentUser() user: any) {
    return this.shippingService.getZones(user.tenantId);
  }

  @Post('shipping/calculate')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'Calculate shipping cost' })
  async calculateShipping(
    @CurrentUser() user: any,
    @Body() body: { items: any[]; address: any },
  ) {
    return this.shippingService.calculate(user.tenantId, body.items, body.address);
  }

  // ==========================================================================
  // DASHBOARD
  // ==========================================================================

  @Get('stats')
  @RequirePermissions('ecommerce.manage')
  @ApiOperation({ summary: 'Get e-commerce dashboard statistics' })
  async getStats(@CurrentUser() user: any) {
    return this.ecommerceService.getDashboardStats(user.tenantId);
  }
}