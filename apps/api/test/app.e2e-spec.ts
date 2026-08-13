import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { GlobalExceptionFilter } from '../src/common/filters/http-exception.filter';

describe('Pixflow E2E', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    app.useGlobalFilters(new GlobalExceptionFilter());
    app.setGlobalPrefix('api');

    prisma = module.get(PrismaService);
    await app.init();
  });

  afterAll(async () => {
    await prisma.exportJob.deleteMany();
    await prisma.projectVersion.deleteMany();
    await prisma.project.deleteMany();
    await prisma.organizationMember.deleteMany();
    await prisma.organization.deleteMany();
    await prisma.user.deleteMany({ where: { email: { startsWith: 'e2e-' } } });
    await app.close();
  });

  describe('Auth flow', () => {
    let token: string;
    let projectId: string;

    const user = {
      email: `e2e-${Date.now()}@test.com`,
      name: 'E2E User',
      password: 'Password123!',
    };

    it('POST /api/auth/register creates user + org + returns token', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/register')
        .send(user)
        .expect(201);

      expect(res.body.accessToken).toBeDefined();
      expect(res.body.user.email).toBe(user.email);
      token = res.body.accessToken;
    });

    it('POST /api/auth/login returns token', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: user.email, password: user.password })
        .expect(200);

      expect(res.body.accessToken).toBeDefined();
    });

    it('POST /api/auth/login rejects wrong password', async () => {
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: user.email, password: 'wrongpassword' })
        .expect(401);
    });

    it('GET /api/projects requires authentication', async () => {
      await request(app.getHttpServer()).get('/api/projects').expect(401);
    });

    it('POST /api/projects creates a project', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/projects')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'E2E Project' })
        .expect(201);

      expect(res.body.name).toBe('E2E Project');
      projectId = res.body.id;
    });

    it('GET /api/projects returns the project', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/projects')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(res.body.data.some((p: { id: string }) => p.id === projectId)).toBe(true);
    });

    it('POST /api/projects/:id/versions saves a version', async () => {
      const config = { brightness: 1.2, contrast: 1, saturation: 1, grayscale: false };
      const res = await request(app.getHttpServer())
        .post(`/api/projects/${projectId}/versions`)
        .set('Authorization', `Bearer ${token}`)
        .send({ configuration: config })
        .expect(201);

      expect(res.body.configuration).toMatchObject(config);
    });

    it('GET /api/projects/:id/versions returns versions', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/projects/${projectId}/versions`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(res.body.length).toBeGreaterThan(0);
    });
  });

  describe('Tenant isolation', () => {
    let tokenA: string;
    let tokenB: string;
    let projectIdA: string;

    beforeAll(async () => {
      const ts = Date.now();
      const resA = await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({ email: `e2e-a-${ts}@test.com`, name: 'Tenant A', password: 'Password123!' });
      tokenA = resA.body.accessToken;

      const resB = await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({ email: `e2e-b-${ts}@test.com`, name: 'Tenant B', password: 'Password123!' });
      tokenB = resB.body.accessToken;

      const projRes = await request(app.getHttpServer())
        .post('/api/projects')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: 'Tenant A Project' });
      projectIdA = projRes.body.id;
    });

    it('Tenant B cannot access Tenant A project', async () => {
      await request(app.getHttpServer())
        .get(`/api/projects/${projectIdA}`)
        .set('Authorization', `Bearer ${tokenB}`)
        .expect(403);
    });

    it('Tenant B cannot create version in Tenant A project', async () => {
      await request(app.getHttpServer())
        .post(`/api/projects/${projectIdA}/versions`)
        .set('Authorization', `Bearer ${tokenB}`)
        .send({ configuration: { brightness: 1 } })
        .expect(403);
    });

    it("Tenant B cannot delete Tenant A's project", async () => {
      await request(app.getHttpServer())
        .delete(`/api/projects/${projectIdA}`)
        .set('Authorization', `Bearer ${tokenB}`)
        .expect(403);
    });
  });
});
