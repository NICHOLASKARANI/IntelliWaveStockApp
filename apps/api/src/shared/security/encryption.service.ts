import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

@Injectable()
export class EncryptionService {
  private readonly algorithm = 'aes-256-gcm';
  private readonly key: Buffer;
  private readonly ivLength = 16;
  private readonly tagLength = 16;
  private readonly saltLength = 64;

  constructor(private readonly configService: ConfigService) {
    const encryptionKey = this.configService.get<string>(
      'ENCRYPTION_KEY',
      'change-me-32-byte-key-here!!',
    );
    // Ensure key is 32 bytes
    this.key = Buffer.from(encryptionKey.padEnd(32).slice(0, 32));
  }

  /**
   * Encrypt data
   */
  encrypt(text: string): string {
    const iv = crypto.randomBytes(this.ivLength);
    const cipher = crypto.createCipheriv(this.algorithm, this.key, iv);

    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    const tag = cipher.getAuthTag();

    // Format: iv:tag:encrypted
    return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted}`;
  }

  /**
   * Decrypt data
   */
  decrypt(encryptedText: string): string {
    const parts = encryptedText.split(':');
    if (parts.length !== 3) {
      throw new Error('Invalid encrypted text format');
    }

    const iv = Buffer.from(parts[0], 'hex');
    const tag = Buffer.from(parts[1], 'hex');
    const encrypted = parts[2];

    const decipher = crypto.createDecipheriv(this.algorithm, this.key, iv);
    decipher.setAuthTag(tag);

    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  }

  /**
   * Encrypt an object
   */
  encryptObject(obj: Record<string, any>): string {
    return this.encrypt(JSON.stringify(obj));
  }

  /**
   * Decrypt to an object
   */
  decryptObject<T = Record<string, any>>(encryptedText: string): T {
    return JSON.parse(this.decrypt(encryptedText));
  }

  /**
   * Generate a random encryption key
   */
  static generateKey(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Generate a random IV
   */
  static generateIV(): string {
    return crypto.randomBytes(16).toString('hex');
  }

  /**
   * Hash data with salt (one-way, for storing sensitive lookups)
   */
  hashWithSalt(data: string, salt?: string): string {
    const effectiveSalt = salt || crypto.randomBytes(this.saltLength).toString('hex');
    const hash = crypto
      .createHmac('sha512', this.key)
      .update(data + effectiveSalt)
      .digest('hex');
    return `${effectiveSalt}:${hash}`;
  }

  /**
   * Verify salted hash
   */
  verifyHash(data: string, hashWithSalt: string): boolean {
    const [salt, originalHash] = hashWithSalt.split(':');
    const newHash = this.hashWithSalt(data, salt);
    return newHash === hashWithSalt;
  }

  /**
   * Mask sensitive data (e.g., for logging)
   */
  static maskSensitive(text: string, visibleChars: number = 4): string {
    if (!text || text.length <= visibleChars) return '***';
    const masked = '*'.repeat(Math.max(0, text.length - visibleChars));
    return masked + text.slice(-visibleChars);
  }
}