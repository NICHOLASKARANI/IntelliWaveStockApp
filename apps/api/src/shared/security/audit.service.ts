import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
import { RedisService } from '@shared/cache/redis.service';

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async log(data: {
    tenantId: string;
    userId?: string;
    action: string;
    entity: string;
    entityId?: string;
    oldValues?: any;
    newValues?: any;
    ipAddress?: string;
    userAgent?: string;
    metadata?: any;
  }) {
    try {
      // Write to database
      await this.prisma.auditLog.create({
        data: {
          tenantId: data.tenantId,
          userId: data.userId || null,
          action: data.action,
          entity: data.entity,
          entityId: data.entityId || null,
          oldValues: data.oldValues || null,
          newValues: data.newValues || null,
          ipAddress: data.ipAddress || null,
          userAgent: data.userAgent || null,
          metadata: data.metadata || {},
        },
      });

      // Also write to Redis for real-time monitoring
      const auditKey = `audit:${data.tenantId}:recent`;
      const auditEntry = {
        action: data.action,
        entity: data.entity,
        entityId: data.entityId,
        userId: data.userId,
        timestamp: new Date().toISOString(),
      };

      await this.redis.getClient().lpush(auditKey, JSON.stringify(auditEntry));
      await this.redis.getClient().ltrim(auditKey, 0, 999); // Keep last 1000 entries

      // Log sensitive actions
      const sensitiveActions = [
        'LOGIN', 'LOGIN_FAILED', 'PASSWORD_CHANGE', 'PASSWORD_RESET',
        'MFA_ENABLED', 'MFA_DISABLED', 'ROLE_CHANGE', 'PERMISSION_CHANGE',
        'DELETE', 'BULK_DELETE', 'EXPORT_DATA', 'API_KEY_CREATED',
      ];

      if (sensitiveActions.includes(data.action)) {
        this.logger.warn(
          `SENSITIVE ACTION: ${data.action} on ${data.entity} (${data.entityId}) by user ${data.userId} from IP ${data.ipAddress}`,
        );
      }
    } catch (error) {
      // Audit logging should never break the application
      this.logger.error('Failed to write audit log:', error);
    }
  }

  async getAuditTrail(
    tenantId: string,
    filters: {
      userId?: string;
      action?: string;
      entity?: string;
      entityId?: string;
      startDate?: string;
      endDate?: string;
      skip?: number;
      take?: number;
    },
  ) {
    const { skip = 0, take = 50, userId, action, entity, entityId, startDate, endDate } = filters;

    const where: any = { tenantId };

    if (userId) where.userId = userId;
    if (action) where.action = action;
    if (entity) where.entity = entity;
    if (entityId) where.entityId = entityId;

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate) where.createdAt.lte = new Date(endDate);
    }

    const [logs, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { email: true, firstName: true, lastName: true } },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      data: logs.map((log) => ({
        ...log,
        user: log.user ? `${log.user.firstName} ${log.user.lastName}` : 'System',
      })),
      pagination: {
        page: Math.floor(skip / take) + 1,
        limit: take,
        total,
        totalPages: Math.ceil(total / take),
      },
    };
  }

  async getRecentActivity(tenantId: string, limit: number = 20) {
    const key = `audit:${tenantId}:recent`;
    const entries = await this.redis.getClient().lrange(key, 0, limit - 1);

    return entries.map((entry: string) => {
      try {
        return JSON.parse(entry);
      } catch {
        return null;
      }
    }).filter(Boolean);
  }

  async getSecurityEvents(tenantId: string) {
    const securityActions = [
      'LOGIN', 'LOGIN_FAILED', 'PASSWORD_CHANGE', 'PASSWORD_RESET',
      'MFA_ENABLED', 'MFA_DISABLED', 'ROLE_CHANGE', 'PERMISSION_CHANGE',
      'API_KEY_CREATED', 'API_KEY_REVOKED',
    ];

    return this.prisma.auditLog.findMany({
      where: {
        tenantId,
        action: { in: securityActions },
        createdAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        user: { select: { email: true } },
      },
    });
  }
}