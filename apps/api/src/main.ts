import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { StorageService } from './storage/storage.service';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn', 'log'] });

  const cfg = app.get(ConfigService);
  const port = cfg.get<number>('port') ?? 3000;
  const corsOrigin = cfg.get<string>('corsOrigin') ?? 'http://localhost:5173';

  app.enableCors({ origin: corsOrigin, credentials: true });
  app.setGlobalPrefix('api');

  const storage = app.get(StorageService);
  await storage.ensureBucket();

  await app.listen(port);
  console.log(`API running on http://localhost:${port}`);
}

bootstrap();
