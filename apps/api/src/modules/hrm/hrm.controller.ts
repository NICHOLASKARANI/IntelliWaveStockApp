import {
  Controller, Get, Post, Put, Delete, Body, Param, Query,
  UseGuards, HttpCode, HttpStatus, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery, ApiConsumes } from '@nestjs/swagger';
import { RolesGuard } from '@core/guards/roles.guard';
import { PermissionsGuard } from '@core/guards/permissions.guard';
import { TenantGuard } from '@core/guards/tenant.guard';
import { RequirePermissions } from '@core/decorators/permissions.decorator';
import { CurrentUser } from '@core/decorators/current-user.decorator';
import { AuditLog } from '@core/decorators/audit-log.decorator';
import { HrmService } from './hrm.service';
import { EmployeeService } from './services/employee.service';
import { AttendanceService } from './services/attendance.service';
import { LeaveService } from './services/leave.service';
import { PayrollService } from './services/payroll.service';
import { PerformanceService } from './services/performance.service';
import { DepartmentService } from './services/department.service';
import {
  CreateEmployeeDto, UpdateEmployeeDto,
  CheckInDto, CheckOutDto,
  CreateLeaveDto, UpdateLeaveDto,
  CreatePayrollDto, ProcessPayrollDto,
  CreatePerformanceReviewDto, UpdatePerformanceReviewDto,
  CreateDepartmentDto, UpdateDepartmentDto,
  EmployeeQueryDto,
} from './dto/hrm.dto';

@ApiTags('HRM')
@Controller('hrm')
@UseGuards(TenantGuard, RolesGuard, PermissionsGuard)
@ApiBearerAuth('JWT-auth')
export class HrmController {
  constructor(
    private readonly hrmService: HrmService,
    private readonly employeeService: EmployeeService,
    private readonly attendanceService: AttendanceService,
    private readonly leaveService: LeaveService,
    private readonly payrollService: PayrollService,
    private readonly performanceService: PerformanceService,
    private readonly departmentService: DepartmentService,
  ) {}

  // ==========================================================================
  // DEPARTMENTS
  // ==========================================================================

  @Get('departments')
  @RequirePermissions('employees.view')
  @ApiOperation({ summary: 'List all departments' })
  async findAllDepartments(@CurrentUser() user: any) {
    return this.departmentService.findAll(user.tenantId);
  }

  @Get('departments/tree')
  @RequirePermissions('employees.view')
  @ApiOperation({ summary: 'Get department tree' })
  async getDepartmentTree(@CurrentUser() user: any) {
    return this.departmentService.getTree(user.tenantId);
  }

  @Post('departments')
  @RequirePermissions('employees.manage')
  @ApiOperation({ summary: 'Create department' })
  @HttpCode(HttpStatus.CREATED)
  async createDepartment(
    @CurrentUser() user: any,
    @Body() dto: CreateDepartmentDto,
  ) {
    return this.departmentService.create(user.tenantId, dto);
  }

  @Put('departments/:id')
  @RequirePermissions('employees.manage')
  @ApiOperation({ summary: 'Update department' })
  async updateDepartment(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: UpdateDepartmentDto,
  ) {
    return this.departmentService.update(user.tenantId, id, dto);
  }

  @Delete('departments/:id')
  @RequirePermissions('employees.manage')
  @ApiOperation({ summary: 'Delete department' })
  @HttpCode(HttpStatus.OK)
  async deleteDepartment(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.departmentService.delete(user.tenantId, id);
  }

  // ==========================================================================
  // EMPLOYEES
  // ==========================================================================

  @Get('employees')
  @RequirePermissions('employees.view')
  @ApiOperation({ summary: 'List all employees' })
  @ApiQuery({ name: 'skip', required: false })
  @ApiQuery({ name: 'take', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'departmentId', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'branchId', required: false })
  async findAllEmployees(
    @CurrentUser() user: any,
    @Query() query: EmployeeQueryDto,
  ) {
    return this.employeeService.findAll(user.tenantId, query);
  }

  @Get('employees/:id')
  @RequirePermissions('employees.view')
  @ApiOperation({ summary: 'Get employee by ID' })
  async findEmployeeById(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.employeeService.findById(user.tenantId, id);
  }

  @Post('employees')
  @RequirePermissions('employees.manage')
  @AuditLog('CREATE_EMPLOYEE', 'Employee')
  @ApiOperation({ summary: 'Create new employee' })
  @HttpCode(HttpStatus.CREATED)
  async createEmployee(
    @CurrentUser() user: any,
    @Body() dto: CreateEmployeeDto,
  ) {
    return this.employeeService.create(user.tenantId, user.id, dto);
  }

  @Put('employees/:id')
  @RequirePermissions('employees.manage')
  @AuditLog('UPDATE_EMPLOYEE', 'Employee')
  @ApiOperation({ summary: 'Update employee' })
  async updateEmployee(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: UpdateEmployeeDto,
  ) {
    return this.employeeService.update(user.tenantId, id, dto);
  }

  @Delete('employees/:id')
  @RequirePermissions('employees.manage')
  @AuditLog('TERMINATE_EMPLOYEE', 'Employee')
  @ApiOperation({ summary: 'Terminate employee' })
  @HttpCode(HttpStatus.OK)
  async deleteEmployee(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body('terminationDate') terminationDate?: string,
    @Body('reason') reason?: string,
  ) {
    return this.employeeService.terminate(user.tenantId, id, terminationDate, reason);
  }

  @Post('employees/:id/documents')
  @RequirePermissions('employees.manage')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({ summary: 'Upload employee document' })
  async uploadDocument(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.employeeService.uploadDocument(user.tenantId, id, file);
  }

  @Get('employees/stats')
  @RequirePermissions('employees.view')
  @ApiOperation({ summary: 'Get employee statistics' })
  async getEmployeeStats(@CurrentUser() user: any) {
    return this.employeeService.getStats(user.tenantId);
  }

  // ==========================================================================
  // ATTENDANCE
  // ==========================================================================

  @Get('attendance')
  @RequirePermissions('employees.view')
  @ApiOperation({ summary: 'List attendance records' })
  @ApiQuery({ name: 'employeeId', required: false })
  @ApiQuery({ name: 'departmentId', required: false })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'skip', required: false })
  @ApiQuery({ name: 'take', required: false })
  async findAttendance(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.attendanceService.findAll(user.tenantId, query);
  }

  @Post('attendance/check-in')
  @RequirePermissions('employees.view')
  @AuditLog('CHECK_IN', 'Attendance')
  @ApiOperation({ summary: 'Record check-in' })
  @HttpCode(HttpStatus.CREATED)
  async checkIn(
    @CurrentUser() user: any,
    @Body() dto: CheckInDto,
  ) {
    return this.attendanceService.checkIn(user.tenantId, user.id, dto);
  }

  @Post('attendance/check-out')
  @RequirePermissions('employees.view')
  @AuditLog('CHECK_OUT', 'Attendance')
  @ApiOperation({ summary: 'Record check-out' })
  @HttpCode(HttpStatus.OK)
  async checkOut(
    @CurrentUser() user: any,
    @Body() dto: CheckOutDto,
  ) {
    return this.attendanceService.checkOut(user.tenantId, user.id, dto);
  }

  @Get('attendance/today')
  @RequirePermissions('employees.view')
  @ApiOperation({ summary: 'Get today attendance summary' })
  async getTodayAttendance(
    @CurrentUser() user: any,
    @Query('departmentId') departmentId?: string,
  ) {
    return this.attendanceService.getTodaySummary(user.tenantId, departmentId);
  }

  @Get('attendance/report')
  @RequirePermissions('employees.view')
  @ApiOperation({ summary: 'Get attendance report' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'employeeId', required: false })
  async getAttendanceReport(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.attendanceService.getReport(user.tenantId, query);
  }

  // ==========================================================================
  // LEAVE MANAGEMENT
  // ==========================================================================

  @Get('leaves')
  @RequirePermissions('employees.view')
  @ApiOperation({ summary: 'List leave requests' })
  @ApiQuery({ name: 'employeeId', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'skip', required: false })
  @ApiQuery({ name: 'take', required: false })
  async findAllLeaves(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.leaveService.findAll(user.tenantId, query);
  }

  @Get('leaves/:id')
  @RequirePermissions('employees.view')
  @ApiOperation({ summary: 'Get leave by ID' })
  async findLeaveById(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.leaveService.findById(user.tenantId, id);
  }

  @Post('leaves')
  @RequirePermissions('employees.view')
  @AuditLog('APPLY_LEAVE', 'Leave')
  @ApiOperation({ summary: 'Apply for leave' })
  @HttpCode(HttpStatus.CREATED)
  async applyLeave(
    @CurrentUser() user: any,
    @Body() dto: CreateLeaveDto,
  ) {
    return this.leaveService.apply(user.tenantId, user.id, dto);
  }

  @Put('leaves/:id')
  @RequirePermissions('employees.view')
  @ApiOperation({ summary: 'Update leave request' })
  async updateLeave(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: UpdateLeaveDto,
  ) {
    return this.leaveService.update(user.tenantId, id, dto);
  }

  @Post('leaves/:id/approve')
  @RequirePermissions('employees.manage')
  @AuditLog('APPROVE_LEAVE', 'Leave')
  @ApiOperation({ summary: 'Approve leave request' })
  @HttpCode(HttpStatus.OK)
  async approveLeave(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.leaveService.approve(user.tenantId, user.id, id);
  }

  @Post('leaves/:id/reject')
  @RequirePermissions('employees.manage')
  @AuditLog('REJECT_LEAVE', 'Leave')
  @ApiOperation({ summary: 'Reject leave request' })
  @HttpCode(HttpStatus.OK)
  async rejectLeave(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body('reason') reason?: string,
  ) {
    return this.leaveService.reject(user.tenantId, user.id, id, reason);
  }

  @Post('leaves/:id/cancel')
  @RequirePermissions('employees.view')
  @ApiOperation({ summary: 'Cancel leave request' })
  @HttpCode(HttpStatus.OK)
  async cancelLeave(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.leaveService.cancel(user.tenantId, id);
  }

  @Get('leaves/balance/:employeeId')
  @RequirePermissions('employees.view')
  @ApiOperation({ summary: 'Get employee leave balance' })
  async getLeaveBalance(
    @CurrentUser() user: any,
    @Param('employeeId') employeeId: string,
  ) {
    return this.leaveService.getBalance(user.tenantId, employeeId);
  }

  // ==========================================================================
  // PAYROLL
  // ==========================================================================

  @Get('payroll')
  @RequirePermissions('employees.view')
  @ApiOperation({ summary: 'List payroll records' })
  @ApiQuery({ name: 'period', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'skip', required: false })
  @ApiQuery({ name: 'take', required: false })
  async findAllPayroll(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.payrollService.findAll(user.tenantId, query);
  }

  @Get('payroll/:id')
  @RequirePermissions('employees.view')
  @ApiOperation({ summary: 'Get payroll by ID' })
  async findPayrollById(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.payrollService.findById(user.tenantId, id);
  }

  @Post('payroll/generate')
  @RequirePermissions('employees.manage')
  @ApiOperation({ summary: 'Generate payroll for period' })
  @HttpCode(HttpStatus.CREATED)
  async generatePayroll(
    @CurrentUser() user: any,
    @Body() dto: CreatePayrollDto,
  ) {
    return this.payrollService.generate(user.tenantId, user.id, dto);
  }

  @Post('payroll/:id/process')
  @RequirePermissions('employees.manage')
  @AuditLog('PROCESS_PAYROLL', 'Payroll')
  @ApiOperation({ summary: 'Process payroll' })
  @HttpCode(HttpStatus.OK)
  async processPayroll(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: ProcessPayrollDto,
  ) {
    return this.payrollService.process(user.tenantId, user.id, id, dto);
  }

  @Post('payroll/:id/approve')
  @RequirePermissions('employees.manage')
  @AuditLog('APPROVE_PAYROLL', 'Payroll')
  @ApiOperation({ summary: 'Approve payroll' })
  @HttpCode(HttpStatus.OK)
  async approvePayroll(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.payrollService.approve(user.tenantId, user.id, id);
  }

  @Get('payroll/payslip/:employeeId/:period')
  @RequirePermissions('employees.view')
  @ApiOperation({ summary: 'Get payslip for employee' })
  async getPayslip(
    @CurrentUser() user: any,
    @Param('employeeId') employeeId: string,
    @Param('period') period: string,
  ) {
    return this.payrollService.getPayslip(user.tenantId, employeeId, period);
  }

  @Get('payroll/report')
  @RequirePermissions('employees.view')
  @ApiOperation({ summary: 'Get payroll report' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async getPayrollReport(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.payrollService.getReport(user.tenantId, query);
  }

  // ==========================================================================
  // PERFORMANCE
  // ==========================================================================

  @Get('performance')
  @RequirePermissions('employees.view')
  @ApiOperation({ summary: 'List performance reviews' })
  @ApiQuery({ name: 'employeeId', required: false })
  @ApiQuery({ name: 'skip', required: false })
  @ApiQuery({ name: 'take', required: false })
  async findAllReviews(
    @CurrentUser() user: any,
    @Query() query: any,
  ) {
    return this.performanceService.findAll(user.tenantId, query);
  }

  @Post('performance')
  @RequirePermissions('employees.manage')
  @AuditLog('CREATE_REVIEW', 'PerformanceReview')
  @ApiOperation({ summary: 'Create performance review' })
  @HttpCode(HttpStatus.CREATED)
  async createReview(
    @CurrentUser() user: any,
    @Body() dto: CreatePerformanceReviewDto,
  ) {
    return this.performanceService.create(user.tenantId, user.id, dto);
  }

  @Put('performance/:id')
  @RequirePermissions('employees.manage')
  @ApiOperation({ summary: 'Update performance review' })
  async updateReview(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: UpdatePerformanceReviewDto,
  ) {
    return this.performanceService.update(user.tenantId, id, dto);
  }

  // ==========================================================================
  // DASHBOARD
  // ==========================================================================

  @Get('stats')
  @RequirePermissions('employees.view')
  @ApiOperation({ summary: 'Get HRM dashboard statistics' })
  async getStats(@CurrentUser() user: any) {
    return this.hrmService.getDashboardStats(user.tenantId);
  }
}