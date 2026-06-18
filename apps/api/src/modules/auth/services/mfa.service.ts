import { Injectable } from '@nestjs/common';
import * as speakeasy from 'speakeasy';
import * as QRCode from 'qrcode';

@Injectable()
export class MFAService {
  /**
   * Generate TOTP secret and QR code
   */
  async generateSecret(
    email: string,
    issuer: string = 'IntelliWaveStockApp',
  ): Promise<{
    secret: string;
    qrCode: string;
    recoveryCodes: string[];
  }> {
    const secret = speakeasy.generateSecret({
      name: `${issuer}:${email}`,
      length: 20,
    });

    const qrCode = await QRCode.toDataURL(secret.otpauth_url!);
    const recoveryCodes = this.generateRecoveryCodes();

    return {
      secret: secret.base32,
      qrCode,
      recoveryCodes,
    };
  }

  /**
   * Verify TOTP token
   */
  verifyToken(secret: string, token: string): boolean {
    return speakeasy.totp.verify({
      secret,
      encoding: 'base32',
      token,
      window: 1, // Allow 1 step before/after for clock drift
    });
  }

  /**
   * Generate recovery codes
   */
  generateRecoveryCodes(count: number = 10): string[] {
    const codes: string[] = [];
    for (let i = 0; i < count; i++) {
      const code = this.generateRecoveryCode();
      codes.push(code);
    }
    return codes;
  }

  /**
   * Generate a single recovery code
   */
  private generateRecoveryCode(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    for (let i = 0; i < 16; i++) {
      if (i > 0 && i % 4 === 0) code += '-';
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  /**
   * Generate HOTP token
   */
  generateHOTP(secret: string, counter: number): string {
    return speakeasy.hotp({
      secret,
      encoding: 'base32',
      counter,
    });
  }

  /**
   * Verify HOTP token
   */
  verifyHOTP(secret: string, token: string, counter: number): boolean {
    return speakeasy.hotp.verify({
      secret,
      encoding: 'base32',
      token,
      counter,
      window: 5,
    });
  }
}