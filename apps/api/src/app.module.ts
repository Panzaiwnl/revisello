import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { SupabaseAuthGuard } from './common/auth/supabase-auth.guard';
import { PrismaModule } from './common/prisma/prisma.module';
import { OrganizationContextGuard } from './common/tenancy/organization-context.guard';
import { RolesGuard } from './common/tenancy/roles.guard';
import { EnvConfig, validateEnv } from './config/env';
import { ActivityLogsModule } from './modules/activity-logs/activity-logs.module';
import { ApprovalsModule } from './modules/approvals/approvals.module';
import { AuthModule } from './modules/auth/auth.module';
import { ClientsModule } from './modules/clients/clients.module';
import { CommentsModule } from './modules/comments/comments.module';
import { ContentPlansModule } from './modules/content-plans/content-plans.module';
import { ContentsModule } from './modules/contents/contents.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { HealthModule } from './modules/health/health.module';
import { MediaModule } from './modules/media/media.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { OrganizationsModule } from './modules/organizations/organizations.module';
import { PlansModule } from './modules/plans/plans.module';
import { PortalModule } from './modules/portal/portal.module';
import { PublishingModule } from './modules/publishing/publishing.module';
import { SocialIntegrationsModule } from './modules/social-integrations/social-integrations.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    EventEmitterModule.forRoot(),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvConfig, true>) => [
        {
          ttl: config.get('THROTTLE_TTL_MS', { infer: true }),
          limit: config.get('THROTTLE_LIMIT', { infer: true }),
        },
      ],
    }),
    PrismaModule,
    HealthModule,
    AuthModule,
    PlansModule,
    OrganizationsModule,
    ClientsModule,
    ContentPlansModule,
    MediaModule,
    ContentsModule,
    CommentsModule,
    ApprovalsModule,
    PortalModule,
    DashboardModule,
    NotificationsModule,
    ActivityLogsModule,
    SocialIntegrationsModule,
    PublishingModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: SupabaseAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: OrganizationContextGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
})
export class AppModule {}
