import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '@shared/cache/redis.service';

@Injectable()
export class WafService {
  private readonly logger = new Logger(WafService.name);
  private readonly enabled: boolean;

  // Known attack patterns
  private readonly attackPatterns = {
    pathTraversal: /\.\.\/|\.\.\\/g,
    commandInjection: /[;&|`$()]/g,
    fileInclusion: /(\.\.\/.*\.(php|asp|jsp|py|rb|pl|cgi))/gi,
    scannerUserAgents: [
      'nikto', 'sqlmap', 'nmap', 'masscan', 'nessus',
      'acunetix', 'appscan', 'burpsuite', 'w3af', 'zap',
      'openvas', 'grendel-scan', 'havij', 'netsparker',
    ],
    maliciousFileTypes: [
      '.php', '.asp', '.aspx', '.jsp', '.cgi', '.pl',
      '.exe', '.dll', '.bat', '.sh', '.py',
    ],
  };

  constructor(
    private readonly configService: ConfigService,
    private readonly redis: RedisService,
  ) {
    this.enabled = this.configService.get<boolean>('security.waf.enabled', false);
  }

  async inspectRequest(request: any): Promise<{ blocked: boolean; reason?: string }> {
    if (!this.enabled) return { blocked: false };

    const ip = request.ip || request.connection?.remoteAddress;
    const url = request.url;
    const method = request.method;
    const userAgent = (request.headers['user-agent'] || '').toLowerCase();

    // Check if IP is already blocked
    const isBlocked = await this.redis.get(`waf:blocked:${ip}`);
    if (isBlocked) {
      return { blocked: true, reason: 'IP blocked' };
    }

    // Check for scanner user agents
    if (this.attackPatterns.scannerUserAgents.some((ua) => userAgent.includes(ua))) {
      await this.blockIp(ip, 3600, 'Scanner user agent detected');
      return { blocked: true, reason: 'Blocked security scanner' };
    }

    // Check for path traversal
    if (this.attackPatterns.pathTraversal.test(url)) {
      await this.blockIp(ip, 1800, 'Path traversal attempt');
      return { blocked: true, reason: 'Path traversal detected' };
    }

    // Check for command injection in query parameters
    if (request.query) {
      const queryString = JSON.stringify(request.query);
      if (this.attackPatterns.commandInjection.test(queryString)) {
        this.logger.warn(`Potential command injection from ${ip}: ${queryString}`);
        await this.rateLimitIp(ip);
      }
    }

    // Check for malicious file uploads
    if (method === 'POST' && request.file) {
      const fileName = request.file.originalname || '';
      const ext = '.' + fileName.split('.').pop()?.toLowerCase();

      if (this.attackPatterns.maliciousFileTypes.includes(ext)) {
        return { blocked: true, reason: `Blocked file type: ${ext}` };
      }
    }

    // Rate limit suspicious IPs
    const score = await this.getThreatScore(ip);
    if (score > 50) {
      return { blocked: true, reason: 'Threat score exceeded' };
    }

    return { blocked: false };
  }

  private async blockIp(ip: string, durationSeconds: number, reason: string): Promise<void> {
    await this.redis.set(`waf:blocked:${ip}`, reason, durationSeconds);
    this.logger.warn(`WAF blocked IP ${ip}: ${reason}`);
  }

  private async rateLimitIp(ip: string): Promise<void> {
    const key = `waf:rate:${ip}`;
    const count = (await this.redis.get<number>(key)) || 0;

    if (count >= 10) {
      await this.blockIp(ip, 3600, 'Rate limit exceeded');
    } else {
      await this.redis.set(key, count + 1, 60);
    }
  }

  private async getThreatScore(ip: string): Promise<number> {
    const key = `waf:score:${ip}`;
    return (await this.redis.get<number>(key)) || 0;
  }
}