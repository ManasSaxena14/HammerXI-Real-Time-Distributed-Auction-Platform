import { Module } from '@nestjs/common';
import { OrganizationGuard } from './organization.guard.js';
import { InvitationsController, OrganizationsController } from './organizations.controller.js';
import { OrganizationsService } from './organizations.service.js';

@Module({
  controllers: [OrganizationsController, InvitationsController],
  providers: [OrganizationsService, OrganizationGuard],
})
export class OrganizationsModule {}
