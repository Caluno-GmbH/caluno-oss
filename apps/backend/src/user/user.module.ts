import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { MetricModule } from '../metric/metric.module';
import { StorageModule } from '../storage/storage.module';
import { PublicUserMapper } from './mappers/public-user.mapper';
import { UserMapper } from './mappers/user.mapper';
import { UserWithProfileMapper } from './mappers/user-with-profile.mapper';
import { UserFieldResolver } from './resolvers/user-field.resolver';
import { UserMutationResolver } from './resolvers/user-mutation.resolver';
import { UserQueryResolver } from './resolvers/user-query.resolver';
import { UserWithProfileFieldResolver } from './resolvers/user-with-profile-field.resolver';
import { SlackReportService } from './services/slack-report.service';
import { SlackReportSchedulerService } from './services/slack-report-scheduler.service';
import { UserService } from './user.service';

@Module({
  imports: [DatabaseModule, AuthModule, StorageModule, MetricModule],
  providers: [
    UserService,
    UserQueryResolver,
    UserMutationResolver,
    UserFieldResolver,
    UserWithProfileFieldResolver,
    UserMapper,
    PublicUserMapper,
    UserWithProfileMapper,
    SlackReportService,
    SlackReportSchedulerService,
  ],
  exports: [UserService, UserMapper, PublicUserMapper],
})
export class UserModule {}
