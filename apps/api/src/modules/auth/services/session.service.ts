import { Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
import { RedisService } from '@shared/cache/redis.service';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Create a new session
   */
  async createSession(
    userId: string,
    refreshToken: string,
    ipAddress: string,
    userAgent: string,
  ) {
    const maxConcurrent = this.configService.get<number>('security.session.maxConcurrent', 5);
    const refreshExpiration = this.configService.get<string>('jwt.refresh.expiresIn', '7d');
    const expiresAt = this.calculateExpiration(refreshExpiration);

    // Check concurrent session limit
    const activeSessions = await this.prisma.session.count({
      where: {
        userId,
        isActive: true,
        expiresAt: { gt: new Date() },
      },
    });

    if (activeSessions >= maxConcurrent) {
      // Remove oldest session
      const oldestSession = await this.prisma.session.findFirst({
        where: {
          userId,
          isActive: true,
        },
        orderBy: { createdAt: 'asc' },
      });

      if (oldestSession) {
        await this.deactivateSession(oldestSession.id);
      }
    }

    // Create session
    const session = await this.prisma.session.create({
      data: {
        userId,
        token: refreshToken,
        refreshToken,
        userAgent,
        ipAddress,
        expiresAt,
      },
    });

    // Cache session in Redis
    await this.redis.set(
      `session:${refreshToken}`,
      JSON.stringify({ id: session.id, userId, expiresAt }),
      this.getTTLFromNow(expiresAt),
    );

    return session;
  }

  /**
   * Find session by refresh token
   */
  async findSessionByRefreshToken(refreshToken: string) {
    // Try Redis first
    const cached = await this.redis.get<string>(`session:${refreshToken}`);
    if (cached) {
      const parsed = JSON.parse(cached);
      return this.prisma.session.findUnique({ where: { id: parsed.id } });
    }

    // Fallback to database
    return this.prisma.session.findFirst({
      where: {
        refreshToken,
        isActive: true,
        expiresAt: { gt: new Date() },
      },
    });
  }

  /**
   * Update session with new refresh token
   */
  async updateSession(
    sessionId: string,
    newRefreshToken: string,
    ipAddress: string,
    userAgent: string,
  ) {
    const session = await this.prisma.session.update({
      where: { id: sessionId },
      data: {
        token: newRefreshToken,
        refreshToken: newRefreshToken,
        ipAddress,
        userAgent,
        lastActivity: new Date(),
      },
    });

    // Update Redis cache
    await this.redis.set(
      `session:${newRefreshToken}`,
      JSON.stringify({ id: session.id, userId: session.userId, expiresAt: session.expiresAt }),
      this.getTTLFromNow(session.expiresAt),
    );

    return session;
  }

  /**
   * Deactivate a session
   */
  async deactivateSession(sessionId: string) {
    const session = await this.prisma.session.update({
      where: { id: sessionId },
      data: { isActive: false },
    });

    if (session?.refreshToken) {
      await this.redis.del(`session:${session.refreshToken}`);
    }
  }

  /**
   * Deactivate session by refresh token
   */
  async deactivateSessionByRefreshToken(refreshToken: string) {
    const session = await this.prisma.session.findFirst({
      where: { refreshToken },
    });

    if (session) {
      await this.deactivateSession(session.id);
    }
  }

  /**
   * Invalidate all sessions for a user
   */
  async invalidateAllUserSessions(userId: string) {
    // Mark all sessions as inactive
    await this.prisma.session.updateMany({
      where: { userId, isActive: true },
      data: { isActive: false },
    });

    // Store invalidation timestamp in Redis
    await this.redis.set(`session:invalidated:${userId}`, Date.now().toString(), 86400 * 7); // 7 days

    // Clear cached sessions
    const sessions = await this.prisma.session.findMany({
      where: { userId },
      select: { refreshToken: true },
    });

    for (const session of sessions) {
      if (session.refreshToken) {
        await this.redis.del(`session:${session.refreshToken}`);
      }
    }
  }

  /**
   * Get active sessions for a user
   */
  async getActiveSessions(userId: string) {
    return this.prisma.session.findMany({
      where: {
        userId,
        isActive: true,
        expiresAt: { gt: new Date() },
      },
      select: {
        id: true,
        ipAddress: true,
        userAgent: true,
        deviceInfo: true,
        location: true,
        lastActivity: true,
        createdAt: true,
        expiresAt: true,
      },
      orderBy: { lastActivity: 'desc' },
    });
  }

  /**
   * Clean up expired sessions
   */
  async cleanupExpiredSessions() {
    await this.prisma.session.updateMany({
      where: {
        expiresAt: { lt: new Date() },
        isActive: true,
      },
      data: { isActive: false },
    });
  }

  /**
   * Calculate expiration date from string
   */
  private calculateExpiration(expiresIn: string): Date {
    const match = expiresIn.match(/^(\d+)(s|m|h|d)$/);
    if (!match) return new Date(Date.now() + 7 * 86400 * 1000);

    const value = parseInt(match[1]);
    const unit = match[2];

    let ms = 0;
    switch (unit) {
      case 's': ms = value * 1000; break;
      case 'm': ms = value * 60000; break;
      case 'h': ms = value * 3600000; break;
      case 'd': ms = value * 86400000; break;
    }

    return new Date(Date.now() + ms);
  }

  /**
   * Get TTL in seconds from now to expiration
   */
  private getTTLFromNow(expiresAt: Date): number {
    const diff = expiresAt.getTime() - Date.now();
    return Math.max(0, Math.floor(diff / 1000));
  }
}