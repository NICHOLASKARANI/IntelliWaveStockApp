import { Module } from '@nestjs/common';
import { CrmController } from './crm.controller';
import { CrmService } from './crm.service';
import { CustomerService } from './services/customer.service';
import { LeadService } from './services/lead.service';
import { OpportunityService } from './services/opportunity.service';
import { LoyaltyService } from './services/loyalty.service';

@Module({
  controllers: [CrmController],
  providers: [
    CrmService,
    CustomerService,
    LeadService,
    OpportunityService,
    LoyaltyService,
  ],
  exports: [CrmService, CustomerService, LeadService],
})
export class CrmModule {}