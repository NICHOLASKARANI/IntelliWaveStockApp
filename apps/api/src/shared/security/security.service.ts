import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '@shared/database/prisma.service';
import { RedisService } from '@shared/cache/redis.service';
import * as crypto from 'crypto';

@Injectable()
export class SecurityService {
  private readonly logger = new Logger(SecurityService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /**
   * Validate password strength
   */
  validatePasswordStrength(password: string): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    const config = {
      minLength: this.configService.get<number>('security.password.minLength', 8),
      requireUppercase: this.configService.get<boolean>('security.password.requireUppercase', true),
      requireLowercase: this.configService.get<boolean>('security.password.requireLowercase', true),
      requireNumbers: this.configService.get<boolean>('security.password.requireNumbers', true),
      requireSpecialChars: this.configService.get<boolean>('security.password.requireSpecialChars', true),
    };

    if (password.length < config.minLength) {
      errors.push(`Password must be at least ${config.minLength} characters long.`);
    }

    if (config.requireUppercase && !/[A-Z]/.test(password)) {
      errors.push('Password must contain at least one uppercase letter.');
    }

    if (config.requireLowercase && !/[a-z]/.test(password)) {
      errors.push('Password must contain at least one lowercase letter.');
    }

    if (config.requireNumbers && !/\d/.test(password)) {
      errors.push('Password must contain at least one number.');
    }

    if (config.requireSpecialChars && !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      errors.push('Password must contain at least one special character.');
    }

    // Check common passwords
    const commonPasswords = [
      'password', 'password123', '12345678', 'qwerty123',
      'admin123', 'letmein', 'welcome', 'monkey',
    ];

    if (commonPasswords.includes(password.toLowerCase())) {
      errors.push('Password is too common. Please choose a stronger password.');
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Check if IP is in blacklist
   */
  async isIpBlacklisted(ip: string): Promise<boolean> {
    const blacklisted = await this.redis.get(`blacklist:ip:${ip}`);
    return !!blacklisted;
  }

  /**
   * Blacklist an IP address
   */
  async blacklistIp(ip: string, durationMinutes: number = 60, reason?: string): Promise<void> {
    await this.redis.set(`blacklist:ip:${ip}`, reason || 'Blocked', durationMinutes * 60);
    this.logger.warn(`IP blacklisted: ${ip} for ${durationMinutes} minutes. Reason: ${reason}`);
  }

  /**
   * Detect and block brute force attempts
   */
  async detectBruteForce(identifier: string, ip: string): Promise<boolean> {
    const key = `bruteforce:${identifier}:${ip}`;
    const attempts = await this.redis.get<number>(key) || 0;

    const maxAttempts = this.configService.get<number>('security.lockout.maxAttempts', 5);

    if (attempts >= maxAttempts) {
      await this.blacklistIp(ip, 15, 'Brute force detected');
      return true;
    }

    await this.redis.set(key, attempts + 1, 300); // 5 minute window
    return false;
  }

  /**
   * Generate a secure random token
   */
  generateSecureToken(length: number = 64): string {
    return crypto.randomBytes(length).toString('hex');
  }

  /**
   * Hash sensitive data for storage (one-way)
   */
  hashSensitiveData(data: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto
      .pbkdf2Sync(data, salt, 10000, 64, 'sha512')
      .toString('hex');
    return `${salt}:${hash}`;
  }

  /**
   * Verify hashed data
   */
  verifyHashedData(data: string, hashedData: string): boolean {
    const [salt, originalHash] = hashedData.split(':');
    const hash = crypto
      .pbkdf2Sync(data, salt, 10000, 64, 'sha512')
      .toString('hex');
    return hash === originalHash;
  }

  /**
   * Anonymize IP address for logging (GDPR compliance)
   */
  anonymizeIp(ip: string): string {
    if (ip.includes('.')) {
      // IPv4
      const parts = ip.split('.');
      return `${parts[0]}.${parts[1]}.0.0`;
    } else if (ip.includes(':')) {
      // IPv6
      return ip.split(':').slice(0, 4).join(':') + '::';
    }
    return '0.0.0.0';
  }

  /**
   * Check for suspicious activity patterns
   */
  async checkSuspiciousActivity(tenantId: string, userId: string, ip: string): Promise<{
    isSuspicious: boolean;
    reasons: string[];
  }> {
    const reasons: string[] = [];

    // Check for multiple IPs in short time
    const recentIps = await this.redis.get<string[]>(`ips:${userId}`) || [];
    if (recentIps.length >= 3 && !recentIps.includes(ip)) {
      reasons.push('Login from multiple IP addresses detected');
    }

    // Check for unusual hour activity
    const hour = new Date().getHours();
    const userHourPattern = await this.redis.get<any>(`hourly_pattern:${userId}`);
    if (userHourPattern && (hour < userHourPattern.earliest || hour > userHourPattern.latest)) {
      reasons.push('Login outside normal hours');
    }

    // Check geo-location inconsistency
    const lastIp = await this.redis.get<string>(`last_ip:${userId}`);
    if (lastIp && lastIp !== ip) {
      // In production, compare geo-locations
      reasons.push('Login from different location');
    }

    // Update tracking data
    await this.redis.set(`last_ip:${userId}`, ip, 86400);
    recentIps.push(ip);
    if (recentIps.length > 10) recentIps.shift();
    await this.redis.set(`ips:${userId}`, recentIps, 3600);

    return {
      isSuspicious: reasons.length >= 2,
      reasons,
    };
  }

  /**
   * Generate content security policy header
   */
  generateCSP(): string {
    const csp = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://js.stripe.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "img-src 'self' data: https: blob:",
      "font-src 'self' https://fonts.gstatic.com",
      "connect-src 'self' https://api.intelliwave.app wss://api.intelliwave.app https://api.openai.com https://api.anthropic.com",
      "frame-src 'self' https://js.stripe.com https://hooks.stripe.com",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "upgrade-insecure-requests",
    ];

    return csp.join('; ');
  }
}