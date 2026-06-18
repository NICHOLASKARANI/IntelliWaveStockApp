import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class TokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Generate access and refresh token pair
   */
  async generateTokenPair(user: any): Promise<{
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
  }> {
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
      organizationId: user.organizationId,
      branchId: user.branchId,
    };

    const accessToken = this.jwtService.sign(payload);

    const refreshToken = this.generateRefreshToken();

    const expiresIn = this.parseExpiration(
      this.configService.get<string>('jwt.access.expiresIn', '15m'),
    );

    return {
      accessToken,
      refreshToken,
      expiresIn,
    };
  }

  /**
   * Generate MFA verification token
   */
  generateMFAToken(userId: string): string {
    const payload = {
      sub: userId,
      type: 'mfa',
      jti: uuidv4(),
    };

    return this.jwtService.sign(payload, {
      expiresIn: '5m',
      secret: this.configService.get<string>('jwt.access.secret'),
    });
  }

  /**
   * Verify MFA token
   */
  async verifyMFAToken(token: string): Promise<any> {
    try {
      const payload = this.jwtService.verify(token, {
        secret: this.configService.get<string>('jwt.access.secret'),
      });

      if (payload.type !== 'mfa') {
        return null;
      }

      return payload;
    } catch {
      return null;
    }
  }

  /**
   * Generate a secure refresh token
   */
  private generateRefreshToken(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    const bytes = new Uint8Array(64);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < 64; i++) {
      result += chars[bytes[i] % chars.length];
    }
    return `rt_${result}`;
  }

  /**
   * Parse expiration string to seconds
   */
  private parseExpiration(expiresIn: string): number {
    const match = expiresIn.match(/^(\d+)(s|m|h|d)$/);
    if (!match) return 900; // Default 15 minutes

    const value = parseInt(match[1]);
    const unit = match[2];

    switch (unit) {
      case 's': return value;
      case 'm': return value * 60;
      case 'h': return value * 3600;
      case 'd': return value * 86400;
      default: return 900;
    }
  }
}