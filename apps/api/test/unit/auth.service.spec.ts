import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from '../../src/modules/auth/auth.service';
import { PrismaService } from '@shared/database/prisma.service';
import { RedisService } from '@shared/cache/redis.service';
import { HashService } from '@shared/security/hash.service';
import { EncryptionService } from '@shared/security/encryption.service';
import { MFAService } from '../../src/modules/auth/services/mfa.service';
import { SessionService } from '../../src/modules/auth/services/session.service';
import { TokenService } from '../../src/modules/auth/services/token.service';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UnauthorizedException, ConflictException } from '@nestjs/common';

describe('AuthService', () => {
  let authService: AuthService;
  let prismaService: PrismaService;
  let hashService: HashService;

  const mockPrismaService = {
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    tenant: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
    organization: {
      create: jest.fn(),
    },
    branch: {
      create: jest.fn(),
    },
    session: {
      create: jest.fn(),
      findFirst: jest.fn(),
      updateMany: jest.fn(),
    },
    subscription: {
      create: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
  };

  const mockRedisService = {
    get: jest.fn(),
    set: jest.fn(),
    del: jest.fn(),
    delByPattern: jest.fn(),
    exists: jest.fn(),
  };

  const mockHashService = {
    hashPassword: jest.fn(),
    comparePassword: jest.fn(),
    generateToken: jest.fn(),
    sha256: jest.fn(),
  };

  const mockJwtService = {
    sign: jest.fn(),
    verify: jest.fn(),
  };

  const mockConfigService = {
    get: jest.fn((key: string, defaultValue?: any) => {
      const config: any = {
        'jwt.access.secret': 'test-secret',
        'jwt.access.expiresIn': '15m',
        'jwt.refresh.secret': 'test-refresh-secret',
        'jwt.refresh.expiresIn': '7d',
        'security.lockout.maxAttempts': 5,
        'security.lockout.duration': 15,
        'app.url': 'http://localhost:3000',
      };
      return config[key] || defaultValue;
    }),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: RedisService, useValue: mockRedisService },
        { provide: HashService, useValue: mockHashService },
        { provide: EncryptionService, useValue: { encrypt: jest.fn((v) => v), decrypt: jest.fn((v) => v) } },
        { provide: MFAService, useValue: { generateSecret: jest.fn(), verifyToken: jest.fn() } },
        { provide: SessionService, useValue: { createSession: jest.fn(), findSessionByRefreshToken: jest.fn() } },
        { provide: TokenService, useValue: { generateTokenPair: jest.fn(), generateMFAToken: jest.fn(), verifyMFAToken: jest.fn() } },
        { provide: JwtService, useValue: mockJwtService },
        { provide: ConfigService, useValue: mockConfigService },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
      ],
    }).compile();

    authService = module.get<AuthService>(AuthService);
    prismaService = module.get<PrismaService>(PrismaService);
    hashService = module.get<HashService>(HashService);
  });

  describe('login', () => {
    it('should login successfully with valid credentials', async () => {
      const mockUser = {
        id: 'user-1',
        email: 'test@example.com',
        passwordHash: 'hashed_password',
        firstName: 'Test',
        lastName: 'User',
        role: 'TENANT_ADMIN',
        status: 'ACTIVE',
        tenantId: 'tenant-1',
        organizationId: 'org-1',
        branchId: 'branch-1',
        mfaEnabled: false,
        passkeyEnabled: false,
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: null,
        lastLoginIp: null,
        avatar: null,
        phone: null,
        emailVerifiedAt: new Date(),
        tenant: { id: 'tenant-1', name: 'Test Corp', slug: 'test-corp', tier: 'PROFESSIONAL', status: 'ACTIVE' },
        organization: { id: 'org-1', name: 'Test Corp' },
        branch: { id: 'branch-1', name: 'Main' },
      };

      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);
      mockHashService.comparePassword.mockResolvedValue(true);
      mockPrismaService.user.update.mockResolvedValue(mockUser);

      const result = await authService.login(
        { email: 'test@example.com', password: 'correct_password' },
        '127.0.0.1',
        'Mozilla/5.0',
      );

      expect(result.requiresMFA).toBe(false);
      expect(result.user).toBeDefined();
      expect(result.user.email).toBe('test@example.com');
    });

    it('should throw UnauthorizedException with invalid password', async () => {
      const mockUser = {
        id: 'user-1',
        email: 'test@example.com',
        passwordHash: 'hashed_password',
        status: 'ACTIVE',
        failedLoginAttempts: 0,
        lockedUntil: null,
      };

      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);
      mockHashService.comparePassword.mockResolvedValue(false);

      await expect(
        authService.login(
          { email: 'test@example.com', password: 'wrong_password' },
          '127.0.0.1',
          'Mozilla/5.0',
        ),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should lock account after max failed attempts', async () => {
      const mockUser = {
        id: 'user-1',
        email: 'test@example.com',
        passwordHash: 'hashed_password',
        status: 'ACTIVE',
        failedLoginAttempts: 4,
        lockedUntil: null,
      };

      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);
      mockHashService.comparePassword.mockResolvedValue(false);
      mockPrismaService.user.update.mockResolvedValue({ ...mockUser, status: 'LOCKED' });

      await expect(
        authService.login(
          { email: 'test@example.com', password: 'wrong_password' },
          '127.0.0.1',
          'Mozilla/5.0',
        ),
      ).rejects.toThrow(UnauthorizedException);

      expect(mockPrismaService.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: 'LOCKED' }),
        }),
      );
    });
  });

  describe('register', () => {
    it('should register new user and create tenant', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(null);
      mockPrismaService.tenant.findUnique.mockResolvedValue(null);
      mockPrismaService.tenant.create.mockResolvedValue({ id: 'tenant-new', name: 'New Corp', slug: 'new-corp' });
      mockPrismaService.organization.create.mockResolvedValue({ id: 'org-new' });
      mockPrismaService.branch.create.mockResolvedValue({ id: 'branch-new' });
      mockPrismaService.user.create.mockResolvedValue({
        id: 'user-new',
        email: 'new@example.com',
        firstName: 'New',
        lastName: 'User',
        role: 'TENANT_ADMIN',
        status: 'ACTIVE',
        tenantId: 'tenant-new',
        organizationId: 'org-new',
        branchId: 'branch-new',
        mfaEnabled: false,
        passkeyEnabled: false,
        avatar: null,
        phone: null,
        emailVerifiedAt: null,
      });
      mockPrismaService.subscription.create.mockResolvedValue({});
      mockHashService.hashPassword.mockResolvedValue('hashed_password');

      const result = await authService.register(
        {
          email: 'new@example.com',
          password: 'SecurePass123!',
          firstName: 'New',
          lastName: 'User',
          tenantName: 'New Corp',
          tenantSlug: 'new-corp',
        },
        '127.0.0.1',
        'Mozilla/5.0',
      );

      expect(result.user).toBeDefined();
      expect(result.user.email).toBe('new@example.com');
    });

    it('should throw ConflictException if email exists', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({ id: 'existing-user' });

      await expect(
        authService.register(
          {
            email: 'existing@example.com',
            password: 'SecurePass123!',
            firstName: 'Existing',
            lastName: 'User',
            tenantName: 'Existing Corp',
            tenantSlug: 'existing-corp',
          },
          '127.0.0.1',
          'Mozilla/5.0',
        ),
      ).rejects.toThrow(ConflictException);
    });
  });
});