import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { TenantTier } from '@prisma/client';

@Injectable()
export class SubscriptionBillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async getPlans() {
    return [
      {
        id: 'free',
        name: 'Free',
        tier: TenantTier.FREE,
        price: 0,
        currency: 'KES',
        features: [
          'Up to 100 products',
          '3 users',
          '1 branch',
          'Basic POS',
          'Basic reports',
          '100 MB storage',
        ],
        highlighted: false,
      },
      {
        id: 'starter',
        name: 'Starter',
        tier: TenantTier.STARTER,
        price: 999,
        currency: 'KES',
        billingCycle: 'MONTHLY',
        features: [
          'Up to 1,000 products',
          '10 users',
          '3 branches',
          'Advanced POS',
          'Basic accounting',
          'CRM',
          'AI Copilot (Basic)',
          'API access',
          '500 MB storage',
        ],
        highlighted: false,
      },
      {
        id: 'professional',
        name: 'Professional',
        tier: TenantTier.PROFESSIONAL,
        price: 2999,
        currency: 'KES',
        billingCycle: 'MONTHLY',
        features: [
          'Up to 10,000 products',
          '50 users',
          '10 branches',
          'Full POS',
          'Full accounting',
          'CRM + Leads',
          'HRM + Payroll',
          'AI Copilot (Full)',
          'E-commerce store',
          'Advanced analytics',
          'Priority support',
          '5 GB storage',
        ],
        highlighted: true,
        badge: 'Most Popular',
      },
      {
        id: 'enterprise',
        name: 'Enterprise',
        tier: TenantTier.ENTERPRISE,
        price: 9999,
        currency: 'KES',
        billingCycle: 'MONTHLY',
        features: [
          'Up to 100,000 products',
          '500 users',
          '100 branches',
          'Everything in Professional',
          'White label',
          'Custom integrations',
          'Dedicated support',
          'SLA guarantee',
          'Unlimited API access',
          '50 GB storage',
        ],
        highlighted: false,
      },
      {
        id: 'unlimited',
        name: 'Unlimited',
        tier: TenantTier.UNLIMITED,
        price: 0,
        currency: 'KES',
        features: [
          'Unlimited everything',
          'All features included',
          'Priority everything',
        ],
        highlighted: false,
        isHidden: true,
      },
    ];
  }

  async getSubscription(tenantId: string) {
    const subscription = await this.prisma.subscription.findUnique({
      where: { tenantId },
      include: {
        tenant: {
          select: { name: true, slug: true, tier: true, status: true },
        },
      },
    });

    if (!subscription) {
      throw new NotFoundException('No subscription found.');
    }

    // Calculate days remaining
    const now = new Date();
    const endDate = subscription.endDate || subscription.trialEndsAt;
    let daysRemaining = 0;

    if (endDate) {
      daysRemaining = Math.max(0, Math.ceil((endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
    }

    const usage = await this.getUsage(tenantId);

    return {
      ...subscription,
      daysRemaining,
      usage,
    };
  }

  async upgradePlan(tenantId: string, planId: string, paymentMethod: string) {
    const plans = await this.getPlans();
    const plan = plans.find((p) => p.id === planId);

    if (!plan) {
      throw new BadRequestException('Invalid plan selected.');
    }

    if (plan.id === 'unlimited') {
      throw new BadRequestException('This plan is not available for purchase.');
    }

    const subscription = await this.prisma.subscription.findUnique({
      where: { tenantId },
    });

    if (!subscription) {
      throw new NotFoundException('No subscription found.');
    }

    // If upgrading to free, just update
    if (plan.price === 0) {
      await this.prisma.subscription.update({
        where: { tenantId },
        data: {
          plan: plan.name,
          tier: plan.tier,
          amount: 0,
          status: 'ACTIVE',
          features: this.getFeatureFlags(plan.tier),
        },
      });

      await this.prisma.tenant.update({
        where: { id: tenantId },
        data: { tier: plan.tier },
      });

      return { success: true, message: `Downgraded to ${plan.name} plan.` };
    }

    // For paid plans, create a payment first
    // In production, integrate with payment gateway

    const payment = await this.prisma.payment.create({
      data: {
        tenantId,
        paymentNumber: `SUB-${Date.now()}`,
        amount: plan.price,
        currency: plan.currency,
        method: paymentMethod as any,
        status: 'PENDING',
        notes: `Subscription upgrade to ${plan.name}`,
      },
    });

    // Update subscription
    await this.prisma.subscription.update({
      where: { tenantId },
      data: {
        plan: plan.name,
        tier: plan.tier,
        amount: plan.price,
        status: 'ACTIVE',
        features: this.getFeatureFlags(plan.tier),
        maxUsers: this.getLimits(plan.tier).maxUsers,
        maxBranches: this.getLimits(plan.tier).maxBranches,
        maxProducts: this.getLimits(plan.tier).maxProducts,
        maxStorageMb: this.getLimits(plan.tier).maxStorageMb,
        paymentMethod,
        nextPaymentAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    await this.prisma.tenant.update({
      where: { id: tenantId },
      data: { tier: plan.tier },
    });

    this.eventEmitter.emit('subscription.upgraded', {
      tenantId,
      oldPlan: subscription.plan,
      newPlan: plan.name,
      amount: plan.price,
    });

    return {
      success: true,
      message: `Upgraded to ${plan.name} plan.`,
      payment,
      newPlan: plan,
    };
  }

  async cancelSubscription(tenantId: string) {
    const subscription = await this.prisma.subscription.findUnique({
      where: { tenantId },
    });

    if (!subscription) throw new NotFoundException('No subscription found.');

    await this.prisma.subscription.update({
      where: { tenantId },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
      },
    });

    this.eventEmitter.emit('subscription.cancelled', {
      tenantId,
      plan: subscription.plan,
    });

    return { message: 'Subscription cancelled. You will have access until the end of your billing period.' };
  }

  async getInvoices(tenantId: string) {
    return this.prisma.payment.findMany({
      where: {
        tenantId,
        notes: { contains: 'Subscription' },
      },
      orderBy: { paymentDate: 'desc' },
      include: {
        transactions: {
          select: { id: true, gateway: true, status: true, gatewayTransactionId: true },
        },
      },
    });
  }

  private async getUsage(tenantId: string) {
    const [users, branches, products, storageUsed] = await Promise.all([
      this.prisma.user.count({ where: { tenantId, deletedAt: null } }),
      this.prisma.branch.count({
        where: { organization: { tenantId } },
      }),
      this.prisma.product.count({ where: { tenantId, deletedAt: null } }),
      this.prisma.attachment.aggregate({
        where: { tenantId },
        _sum: { fileSize: true },
      }),
    ]);

    return {
      users: { used: users },
      branches: { used: branches },
      products: { used: products },
      storageMb: { used: Math.round((storageUsed._sum.fileSize || 0) / (1024 * 1024)) },
    };
  }

  private getFeatureFlags(tier: TenantTier): Record<string, boolean> {
    const features: Record<TenantTier, Record<string, boolean>> = {
      FREE: {
        inventory_management: true, basic_pos: true, customer_management: true,
        basic_accounting: true, basic_reports: true,
        ai_copilot: false, e_commerce: false, api_access: false,
        custom_branding: false, multi_currency: false, advanced_analytics: false,
        priority_support: false, white_label: false, hrm: false, payroll: false,
      },
      STARTER: {
        inventory_management: true, basic_pos: true, customer_management: true,
        basic_accounting: true, basic_reports: true,
        ai_copilot: true, e_commerce: false, api_access: true,
        custom_branding: false, multi_currency: true, advanced_analytics: false,
        priority_support: false, white_label: false, hrm: false, payroll: false,
      },
      PROFESSIONAL: {
        inventory_management: true, basic_pos: true, customer_management: true,
        basic_accounting: true, basic_reports: true,
        ai_copilot: true, e_commerce: true, api_access: true,
        custom_branding: true, multi_currency: true, advanced_analytics: true,
        priority_support: true, white_label: false, hrm: true, payroll: true,
      },
      ENTERPRISE: {
        inventory_management: true, basic_pos: true, customer_management: true,
        basic_accounting: true, basic_reports: true,
        ai_copilot: true, e_commerce: true, api_access: true,
        custom_branding: true, multi_currency: true, advanced_analytics: true,
        priority_support: true, white_label: true, hrm: true, payroll: true,
      },
      UNLIMITED: {
        inventory_management: true, basic_pos: true, customer_management: true,
        basic_accounting: true, basic_reports: true,
        ai_copilot: true, e_commerce: true, api_access: true,
        custom_branding: true, multi_currency: true, advanced_analytics: true,
        priority_support: true, white_label: true, hrm: true, payroll: true,
      },
    };
    return features[tier] || features.FREE;
  }

  private getLimits(tier: TenantTier) {
    const limits: Record<TenantTier, { maxUsers: number; maxBranches: number; maxProducts: number; maxStorageMb: number }> = {
      FREE: { maxUsers: 3, maxBranches: 1, maxProducts: 100, maxStorageMb: 100 },
      STARTER: { maxUsers: 10, maxBranches: 3, maxProducts: 1000, maxStorageMb: 500 },
      PROFESSIONAL: { maxUsers: 50, maxBranches: 10, maxProducts: 10000, maxStorageMb: 5000 },
      ENTERPRISE: { maxUsers: 500, maxBranches: 100, maxProducts: 100000, maxStorageMb: 50000 },
      UNLIMITED: { maxUsers: 999999, maxBranches: 999999, maxProducts: 999999, maxStorageMb: 999999 },
    };
    return limits[tier] || limits.FREE;
  }
}