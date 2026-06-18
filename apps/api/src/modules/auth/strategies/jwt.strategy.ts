import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '@shared/database/prisma.service';
import { RedisService } from '@shared/cache/redis.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('jwt.access.secret'),
      issuer: configService.get<string>('jwt.issuer'),
      audience: configService.get<string>('jwt.audience'),
      passReqToCallback: true,
    });
  }

  async validate(request: any, payload: any) {
    // Check if token is blacklisted
    const isBlacklisted = await this.redis.exists(`blacklist:token:${payload.jti}`);
    if (isBlacklisted) {
      throw new UnauthorizedException('Token has been revoked.');
    }

    // Check if user's sessions have been invalidated
    const sessionInvalidatedAt = await this.redis.get<string>(
      `session:invalidated:${payload.sub}`,
    );
    if (sessionInvalidatedAt) {
      const invalidatedTime = parseInt(sessionInvalidatedAt);
      if (payload.iat * 1000 < invalidatedTime) {
        throw new UnauthorizedException('Token has been revoked due to password change.');
      }
    }

    // Get user from database
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        status: true,
        tenantId: true,
        organizationId: true,
        branchId: true,
        avatar: true,
        emailVerifiedAt: true,
        mfaEnabled: true,
        passkeyEnabled: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('User not found.');
    }

    if (user.status !== 'ACTIVE') {
      throw new UnauthorizedException('User account is not active.');
    }

    // Generate permissions based on role
    const permissions = this.getPermissionsForRole(user.role);

    return {
      ...user,
      permissions,
    };
  }

  private getPermissionsForRole(role: string): string[] {
    const permissionMap: Record<string, string[]> = {
      SUPER_ADMIN: ['*'],
      TENANT_ADMIN: [
        'users.manage', 'users.view',
        'inventory.manage', 'inventory.view',
        'sales.manage', 'sales.view',
        'customers.manage', 'customers.view',
        'accounting.manage', 'accounting.view',
        'employees.manage', 'employees.view',
        'suppliers.manage', 'suppliers.view',
        'reports.view', 'reports.export',
        'settings.manage',
        'ai.access',
        'ecommerce.manage',
      ],
      BRANCH_MANAGER: [
        'users.view',
        'inventory.manage', 'inventory.view',
        'sales.manage', 'sales.view',
        'customers.view',
        'employees.view',
        'reports.view',
        'ai.access',
      ],
      INVENTORY_MANAGER: [
        'inventory.manage', 'inventory.view',
        'suppliers.view',
        'reports.view',
        'ai.access',
      ],
      SALES_MANAGER: [
        'sales.manage', 'sales.view',
        'customers.manage', 'customers.view',
        'reports.view',
        'ai.access',
      ],
      FINANCE_MANAGER: [
        'accounting.manage', 'accounting.view',
        'reports.view', 'reports.export',
        'ai.access',
      ],
      HR_MANAGER: [
        'employees.manage', 'employees.view',
        'reports.view',
      ],
      ACCOUNTANT: [
        'accounting.manage', 'accounting.view',
        'sales.view',
        'reports.view',
      ],
      CASHIER: [
        'sales.create', 'sales.view',
        'customers.view',
        'inventory.view',
      ],
      EMPLOYEE: [
        'profile.view',
      ],
    };

    return permissionMap[role] || [];
  }
}