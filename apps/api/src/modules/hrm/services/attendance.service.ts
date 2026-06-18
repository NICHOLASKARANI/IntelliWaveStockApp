import { Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
@Injectable()
export class AttendanceService {
  constructor(private readonly prisma: PrismaService) {}
  async findAll(tenantId: string, query: any) { return { data: [] }; }
  async checkIn(tenantId: string, userId: string, dto: any) { return { checkedIn: true }; }
  async checkOut(tenantId: string, userId: string, dto: any) { return { checkedOut: true }; }
  async getTodaySummary(tenantId: string, departmentId?: string) { return { present: 0, absent: 0 }; }
  async getReport(tenantId: string, query: any) { return { data: [] }; }
}
