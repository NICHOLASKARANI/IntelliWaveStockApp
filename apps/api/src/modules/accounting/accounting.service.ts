import { Injectable } from '@nestjs/common'; @Injectable() export class AccountingService { async getDashboardStats(tenantId: string) { return { totalInvoices: 0, totalExpenses: 0 }; } }
