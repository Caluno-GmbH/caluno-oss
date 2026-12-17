import {
  MiddlewareConsumer,
  Module,
  NestModule,
  RequestMethod,
} from '@nestjs/common';
import { json } from 'express';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { FileLoader } from './loaders/file.loader';
import { FileService } from './services/file.service';
import { FileDownloadPolicyRegistry } from './services/file-download-policy.registry';
import { S3StorageService } from './services/s3-storage.service';
import { StorageController } from './storage.controller';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [StorageController],
  providers: [
    S3StorageService,
    FileService,
    FileLoader,
    FileDownloadPolicyRegistry,
  ],
  exports: [FileService, S3StorageService, FileDownloadPolicyRegistry],
})
export class StorageModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(json({ limit: '1mb' }))
      .forRoutes({ path: 'storage/*path', method: RequestMethod.ALL });
  }
}
