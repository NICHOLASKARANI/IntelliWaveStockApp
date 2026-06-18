import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../../src/app.module';

describe('IntelliWaveStockApp E2E Tests', () => {
  let app: INestApplication;
  let accessToken: string;
  let tenantId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    app.setGlobalPrefix('v1');
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  // ==========================================================================
  // AUTH TESTS
  // ==========================================================================

  describe('Auth Module', () => {
    const testUser = {
      email: `test_${Date.now()}@intelliwave.app`,
      password: 'Test@123456',
      firstName: 'Test',
      lastName: 'User',
      tenantName: `Test Corp ${Date.now()}`,
      tenantSlug: `test-corp-${Date.now()}`,
    };

    it('POST /v1/auth/register - should register new user', async () => {
      const response = await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send(testUser)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.user).toBeDefined();
      expect(response.body.data.accessToken).toBeDefined();
      expect(response.body.data.refreshToken).toBeDefined();

      accessToken = response.body.data.accessToken;
      tenantId = response.body.data.user.tenantId;
    });

    it('POST /v1/auth/login - should login', async () => {
      const response = await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({ email: testUser.email, password: testUser.password })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.accessToken).toBeDefined();
      accessToken = response.body.data.accessToken;
    });

    it('POST /v1/auth/login - should reject invalid password', async () => {
      await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({ email: testUser.email, password: 'WrongPassword123!' })
        .expect(401);
    });

    it('GET /v1/auth/me - should return user profile', async () => {
      const response = await request(app.getHttpServer())
        .get('/v1/auth/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant-ID', tenantId)
        .expect(200);

      expect(response.body.data.user.email).toBe(testUser.email);
    });

    it('POST /v1/auth/refresh - should refresh token', async () => {
      const loginResponse = await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({ email: testUser.email, password: testUser.password });

      const refreshToken = loginResponse.body.data.refreshToken;

      const response = await request(app.getHttpServer())
        .post('/v1/auth/refresh')
        .send({ refreshToken })
        .expect(200);

      expect(response.body.data.accessToken).toBeDefined();
    });
  });

  // ==========================================================================
  // INVENTORY TESTS
  // ==========================================================================

  describe('Inventory Module', () => {
    let productId: string;

    it('POST /v1/inventory/products - should create product', async () => {
      const response = await request(app.getHttpServer())
        .post('/v1/inventory/products')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant-ID', tenantId)
        .send({
          name: 'Test Product',
          sku: `TST-${Date.now()}`,
          sellingPrice: 100,
          costPrice: 50,
        })
        .expect(201);

      expect(response.body.data.name).toBe('Test Product');
      productId = response.body.data.id;
    });

    it('GET /v1/inventory/products - should list products', async () => {
      const response = await request(app.getHttpServer())
        .get('/v1/inventory/products')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant-ID', tenantId)
        .expect(200);

      expect(response.body.data).toBeInstanceOf(Array);
      expect(response.body.pagination).toBeDefined();
    });

    it('GET /v1/inventory/products/:id - should get product', async () => {
      const response = await request(app.getHttpServer())
        .get(`/v1/inventory/products/${productId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant-ID', tenantId)
        .expect(200);

      expect(response.body.data.id).toBe(productId);
    });

    it('PUT /v1/inventory/products/:id - should update product', async () => {
      await request(app.getHttpServer())
        .put(`/v1/inventory/products/${productId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant-ID', tenantId)
        .send({ name: 'Updated Product', sellingPrice: 150 })
        .expect(200);
    });

    it('DELETE /v1/inventory/products/:id - should delete product', async () => {
      await request(app.getHttpServer())
        .delete(`/v1/inventory/products/${productId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant-ID', tenantId)
        .expect(200);
    });
  });

  // ==========================================================================
  // POS TESTS
  // ==========================================================================

  describe('POS Module', () => {
    let productId: string;
    let warehouseId: string;
    let saleId: string;

    beforeAll(async () => {
      // Create a product for POS testing
      const productRes = await request(app.getHttpServer())
        .post('/v1/inventory/products')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant-ID', tenantId)
        .send({ name: 'POS Test Product', sellingPrice: 200, costPrice: 100 });

      productId = productRes.body.data.id;

      // Get warehouse
      const warehouseRes = await request(app.getHttpServer())
        .get('/v1/inventory/warehouses')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant-ID', tenantId);

      warehouseId = warehouseRes.body.data?.[0]?.id;

      // Add stock
      if (warehouseId) {
        await request(app.getHttpServer())
          .post('/v1/inventory/stock/movements')
          .set('Authorization', `Bearer ${accessToken}`)
          .set('X-Tenant-ID', tenantId)
          .send({
            productId,
            warehouseId,
            type: 'PURCHASE',
            quantity: 100,
          });
      }
    });

    it('POST /v1/pos/sales - should create sale', async () => {
      const response = await request(app.getHttpServer())
        .post('/v1/pos/sales')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant-ID', tenantId)
        .send({
          items: [{ productId, quantity: 2, unitPrice: 200 }],
          paymentMethod: 'CASH',
          amountPaid: 400,
        })
        .expect(201);

      expect(response.body.data.invoiceNumber).toBeDefined();
      expect(response.body.data.status).toBe('COMPLETED');
      saleId = response.body.data.id;
    });

    it('GET /v1/pos/sales/:id - should get sale', async () => {
      const response = await request(app.getHttpServer())
        .get(`/v1/pos/sales/${saleId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant-ID', tenantId)
        .expect(200);

      expect(response.body.data.id).toBe(saleId);
    });
  });

  // ==========================================================================
  // SECURITY TESTS
  // ==========================================================================

  describe('Security', () => {
    it('should reject requests without auth', async () => {
      await request(app.getHttpServer())
        .get('/v1/inventory/products')
        .expect(401);
    });

    it('should reject requests without tenant ID', async () => {
      await request(app.getHttpServer())
        .get('/v1/inventory/products')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(400);
    });

    it('should reject SQL injection attempts', async () => {
      await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({ email: "'; DROP TABLE users; --", password: 'test' })
        .expect(400);
    });

    it('should reject XSS attempts', async () => {
      await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({
          email: '<script>alert("xss")</script>@test.com',
          password: 'test',
        })
        .expect(400);
    });

    it('should enforce rate limiting', async () => {
      const requests = Array.from({ length: 15 }, () =>
        request(app.getHttpServer())
          .post('/v1/auth/login')
          .send({ email: 'ratelimit@test.com', password: 'wrong' }),
      );

      const responses = await Promise.all(requests);
      const tooManyRequests = responses.filter((r) => r.status === 429);

      expect(tooManyRequests.length).toBeGreaterThan(0);
    });
  });

  // ==========================================================================
  // PERFORMANCE TESTS
  // ==========================================================================

  describe('Performance', () => {
    it('should respond to health check quickly', async () => {
      const start = Date.now();
      await request(app.getHttpServer())
        .get('/v1/health')
        .expect(200);
      const duration = Date.now() - start;

      expect(duration).toBeLessThan(100); // Should respond in under 100ms
    });

    it('should list products efficiently', async () => {
      const start = Date.now();
      const response = await request(app.getHttpServer())
        .get('/v1/inventory/products?take=50')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant-ID', tenantId)
        .expect(200);
      const duration = Date.now() - start;

      expect(duration).toBeLessThan(500); // Should respond in under 500ms
    });
  });
});