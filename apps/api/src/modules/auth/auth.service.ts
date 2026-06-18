import { Injectable, UnauthorizedException, BadRequestException, ForbiddenException, ConflictException, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { PrismaService } from "@shared/database/prisma.service";
import { RedisService } from "@shared/cache/redis.service";
import { HashService } from "@shared/security/hash.service";
import { EncryptionService } from "@shared/security/encryption.service";
import { MFAService } from "./services/mfa.service";
import { SessionService } from "./services/session.service";
import { TokenService } from "./services/token.service";

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly redis: RedisService,
    private readonly hashService: HashService,
    private readonly encryptionService: EncryptionService,
    private readonly mfaService: MFAService,
    private readonly sessionService: SessionService,
    private readonly tokenService: TokenService,
  ) {}

  async login(dto: any, ipAddress: string, userAgent: string) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user) throw new UnauthorizedException("Invalid credentials.");
    
    const valid = await this.hashService.comparePassword(dto.password, user.passwordHash);
    if (!valid) throw new UnauthorizedException("Invalid credentials.");
    
    const tokens = await this.tokenService.generateTokenPair(user);
    return { user: { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, role: user.role }, ...tokens };
  }

  async register(dto: any, ipAddress: string, userAgent: string) {
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) throw new ConflictException("Email already exists.");
    
    const tenant = await this.prisma.tenant.create({ data: { name: dto.tenantName, slug: dto.tenantSlug, email: dto.email, tier: "TRIAL", status: "TRIAL" } });
    const org = await this.prisma.organization.create({ data: { tenantId: tenant.id, name: dto.tenantName, isDefault: true } });
    const branch = await this.prisma.branch.create({ data: { organizationId: org.id, name: "Main Branch", isHeadquarters: true } });
    
    const passwordHash = await this.hashService.hashPassword(dto.password);
    const user = await this.prisma.user.create({ data: { tenantId: tenant.id, organizationId: org.id, branchId: branch.id, email: dto.email, passwordHash, firstName: dto.firstName, lastName: dto.lastName, role: "TENANT_ADMIN", status: "ACTIVE" } });
    
    await this.prisma.subscription.create({ data: { tenantId: tenant.id, plan: "Free Trial", status: "ACTIVE", amount: 0 } });
    
    const tokens = await this.tokenService.generateTokenPair(user);
    return { user: { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, role: user.role }, ...tokens };
  }
}
