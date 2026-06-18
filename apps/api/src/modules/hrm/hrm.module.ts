import { Module } from '@nestjs/common';
import { HrmController } from './hrm.controller';
import { HrmService } from './hrm.service';
import { EmployeeService } from './services/employee.service';
import { AttendanceService } from './services/attendance.service';
import { LeaveService } from './services/leave.service';
import { PayrollService } from './services/payroll.service';
import { PerformanceService } from './services/performance.service';
import { DepartmentService } from './services/department.service';

@Module({
  controllers: [HrmController],
  providers: [
    HrmService,
    EmployeeService,
    AttendanceService,
    LeaveService,
    PayrollService,
    PerformanceService,
    DepartmentService,
  ],
  exports: [
    HrmService,
    EmployeeService,
    PayrollService,
  ],
})
export class HrmModule {}