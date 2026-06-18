import {
  Injectable, NotFoundException, BadRequestException, ForbiddenException,
  ConflictException, Logger,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "@shared/database/prisma.service";
import { RedisService } from "@shared/cache/redis.service";
import { EncryptionService } from "@shared/security/encryption.service";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { HashService } from "@shared/security/hash.service";

@Injectable()
export class TenantService {
  private readonly logger = new Logger(TenantService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly configService: ConfigService,
    private readonly encryptionService: EncryptionService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async findAll(params: { skip?: number; take?: number; search?: string; tier?: string; status?: string; orderBy?: string }) {
    const { skip = 0, take = 20, search, tier, status, orderBy } = params;
    const where: any = {};

    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { slug: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
      ];
    }
    if (tier) where.tier = tier;
    if (status) where.status = status;

    const [tenants, total] = await Promise.all([
      this.prisma.tenant.findMany({
        where, skip, take,
        orderBy: orderBy ? { [orderBy]: "desc" } : { createdAt: "desc" },
      }),
      this.prisma.tenant.count({ where }),
    ]);

    return {
      data: tenants,
      pagination: { page: Math.floor(skip / take) + 1, limit: take, total, totalPages: Math.ceil(total / take) },
    };
  }

  async findById(id: string) {
    const tenant = await this.prisma.tenant.findUnique({ where: { id } });
    if (!tenant) throw new NotFoundException("Tenant not found.");
    return tenant;
  }

  async findBySlug(slug: string) {
    const tenant = await this.prisma.tenant.findUnique({ where: { slug } });
    if (!tenant) throw new NotFoundException("Tenant not found.");
    return tenant;
  }

  async create(dto: any) {
    const existingSlug = await this.prisma.tenant.findUnique({ where: { slug: dto.slug } });
    if (existingSlug) throw new ConflictException("A tenant with this slug already exists.");

    const existingEmail = await this.prisma.tenant.findFirst({ where: { email: dto.email } });
    if (existingEmail) throw new ConflictException("A tenant with this email already exists.");

    const tenant = await this.prisma.tenant.create({
      data: {
        name: dto.name, slug: dto.slug, email: dto.email,
        phone: dto.phone, address: dto.address, city: dto.city,
        state: dto.state, country: dto.country || "KE",
        postalCode: dto.postalCode, website: dto.website,
        tier: dto.tier || "FREE", status: dto.status || "TRIAL",
        settings: dto.settings || {}, metadata: dto.metadata || {},
      },
    });

    // Create default organization
    const organization = await this.prisma.organization.create({
      data: { tenantId: tenant.id, name: tenant.name, isDefault: true },
    });

    // Create default branch
    const branch = await this.prisma.branch.create({
      data: { organizationId: organization.id, name: "Head Office", isHeadquarters: true },
    });

    // Create default subscription
    await this.prisma.subscription.create({
      data: {
        tenantId: tenant.id, plan: this.getPlanName(tenant.tier),
        status: "ACTIVE", amount: this.getPlanPrice(tenant.tier),
        currency: (dto.currency as string) || "KES",
        maxUsers: this.getPlanLimits(tenant.tier).maxUsers,
        maxBranches: this.getPlanLimits(tenant.tier).maxBranches,
        maxProducts: this.getPlanLimits(tenant.tier).maxProducts,
        maxStorageMb: this.getPlanLimits(tenant.tier).maxStorageMb,
        startDate: new Date(),
      },
    });

    // Create default admin user if provided
    if (dto.adminEmail && dto.adminPassword) {
      const hashService = new HashService();
      const passwordHash = await hashService.hashPassword(dto.adminPassword);
      await this.prisma.user.create({
        data: {
          tenantId: tenant.id, organizationId: organization.id, branchId: branch.id,
          email: dto.adminEmail, passwordHash,
          firstName: dto.adminFirstName || "Admin", lastName: dto.adminLastName || "User",
          role: "TENANT_ADMIN", status: "ACTIVE",
        },
      });
    }

    this.eventEmitter.emit("tenant.created", { tenantId: tenant.id, tenantName: tenant.name });
    await this.redis.delByPattern("tenant:*");
    return tenant;
  }

  async update(id: string, dto: any) {
    const tenant = await this.findById(id);

    if (dto.slug && dto.slug !== tenant.slug) {
      const existing = await this.prisma.tenant.findUnique({ where: { slug: dto.slug } });
      if (existing) throw new ConflictException("A tenant with this slug already exists.");
    }

    const updated = await this.prisma.tenant.update({
      where: { id },
      data: {
        ...(dto.name && { name: dto.name }),
        ...(dto.slug && { slug: dto.slug }),
        ...(dto.email && { email: dto.email }),
        ...(dto.phone !== undefined && { phone: dto.phone }),
        ...(dto.tier && { tier: dto.tier }),
        ...(dto.status && { status: dto.status }),
      },
    });

    await this.redis.delByPattern("tenant:*");
    return updated;
  }

  async delete(id: string) {
    await this.findById(id);
    await this.prisma.tenant.update({ where: { id }, data: { status: "CANCELLED" } });
    return { message: "Tenant deleted successfully." };
  }

  async getSettings(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { settings: true } });
    if (!tenant) throw new NotFoundException("Tenant not found.");
    return tenant.settings;
  }

  async updateSettings(tenantId: string, dto: any) {
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { settings: true } });
    if (!tenant) throw new NotFoundException("Tenant not found.");
    const updatedSettings = { ...(tenant.settings as any), ...dto };
    await this.prisma.tenant.update({ where: { id: tenantId }, data: { settings: updatedSettings } });
    return updatedSettings;
  }

  async getFeatureFlags(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { tier: true } });
    if (!tenant) throw new NotFoundException("Tenant not found.");
    return this.getFeaturesForTier(tenant.tier);
  }

  async getSubscription(tenantId: string) {
    const sub = await this.prisma.subscription.findUnique({ where: { tenantId } });
    if (!sub) throw new NotFoundException("No subscription found.");
    return sub;
  }

  async checkUserLimit(tenantId: string): Promise<boolean> {
    const sub = await this.prisma.subscription.findUnique({ where: { tenantId }, select: { maxUsers: true } });
    if (!sub) return false;
    const count = await this.prisma.user.count({ where: { tenantId } });
    return count < sub.maxUsers;
  }

  async checkBranchLimit(tenantId: string): Promise<boolean> {
    const sub = await this.prisma.subscription.findUnique({ where: { tenantId }, select: { maxBranches: true } });
    if (!sub) return false;
    const count = await this.prisma.branch.count({ where: { organization: { tenantId } } });
    return count < sub.maxBranches;
  }

  private getPlanName(tier: string): string {
    const names: Record<string, string> = { FREE: "Free", STARTER: "Starter", PROFESSIONAL: "Professional", ENTERPRISE: "Enterprise", UNLIMITED: "Unlimited" };
    return names[tier] || "Free";
  }

  private getPlanPrice(tier: string): number {
    const prices: Record<string, number> = { FREE: 0, STARTER: 999, PROFESSIONAL: 2999, ENTERPRISE: 9999, UNLIMITED: 0 };
    return prices[tier] || 0;
  }

  private getPlanLimits(tier: string) {
    const limits: Record<string, { maxUsers: number; maxBranches: number; maxProducts: number; maxStorageMb: number }> = {
      FREE: { maxUsers: 3, maxBranches: 1, maxProducts: 100, maxStorageMb: 100 },
      STARTER: { maxUsers: 10, maxBranches: 3, maxProducts: 1000, maxStorageMb: 500 },
      PROFESSIONAL: { maxUsers: 50, maxBranches: 10, maxProducts: 10000, maxStorageMb: 5000 },
      ENTERPRISE: { maxUsers: 500, maxBranches: 100, maxProducts: 100000, maxStorageMb: 50000 },
      UNLIMITED: { maxUsers: 999999, maxBranches: 999999, maxProducts: 999999, maxStorageMb: 999999 },
    };
    return limits[tier] || limits.FREE;
  }

  private getFeaturesForTier(tier: string): Record<string, boolean> {
    const features: Record<string, Record<string, boolean>> = {
      FREE: { inventory: true, pos: true, crm: true, accounting: false, ai: false, ecommerce: false },
      STARTER: { inventory: true, pos: true, crm: true, accounting: true, ai: true, ecommerce: false },
      PROFESSIONAL: { inventory: true, pos: true, crm: true, accounting: true, ai: true, ecommerce: true },
      ENTERPRISE: { inventory: true, pos: true, crm: true, accounting: true, ai: true, ecommerce: true },
      UNLIMITED: { inventory: true, pos: true, crm: true, accounting: true, ai: true, ecommerce: true },
    };
    return features[tier] || features.FREE;
  }
}
