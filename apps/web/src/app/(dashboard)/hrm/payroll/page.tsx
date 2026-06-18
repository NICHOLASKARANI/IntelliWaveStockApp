'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/auth.store';
import { apiClient } from '@/lib/api-client';
import { formatCurrency, formatNumber, formatDate, cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import {
  Plus, Calculator, DollarSign, TrendingUp, TrendingDown,
  Loader2, ChevronLeft, ChevronRight, CreditCard, FileText,
  CheckCircle, XCircle, Clock, AlertCircle, Download, Eye,
} from 'lucide-react';

export default function PayrollPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { tenant } = useAuthStore();

  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('all');
  const [showGenerateDialog, setShowGenerateDialog] = useState(false);
  const [payrollPeriod, setPayrollPeriod] = useState('');
  const take = 20;

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['payroll', tenant?.id, page, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams({
        skip: String((page - 1) * take),
        take: String(take),
      });
      if (statusFilter !== 'all') params.set('status', statusFilter);
      const response = await apiClient.get(`/v1/hrm/payroll?${params.toString()}`);
      return response.data;
    },
    enabled: !!tenant?.id,
  });

  const generateMutation = useMutation({
    mutationFn: (data: { period: string }) => apiClient.post('/v1/hrm/payroll/generate', data),
    onSuccess: (response: any) => {
      queryClient.invalidateQueries({ queryKey: ['payroll'] });
      setShowGenerateDialog(false);
      toast.success(`Payroll generated for ${response.data?.summary?.totalEmployees || 0} employees.`);
    },
    onError: (e: any) => toast.error(e.response?.data?.error?.message || 'Failed to generate payroll.'),
  });

  const processMutation = useMutation({
    mutationFn: (id: string) => apiClient.post(`/v1/hrm/payroll/${id}/process`, {}),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['payroll'] }); toast.success('Payroll processed.'); },
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => apiClient.post(`/v1/hrm/payroll/${id}/approve`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['payroll'] }); toast.success('Payroll approved.'); },
  });

  const payrolls = data?.data || [];
  const summary = data?.summary || {};
  const pagination = data?.pagination;

  const getStatusBadge = (status: string) => {
    const variants: Record<string, 'default' | 'secondary' | 'outline' | 'destructive'> = {
      DRAFT: 'secondary',
      PENDING_APPROVAL: 'outline',
      APPROVED: 'default',
      PROCESSED: 'default',
      PAID: 'default',
      CANCELLED: 'destructive',
    };
    return <Badge variant={variants[status] || 'secondary'}>{status.replace('_', ' ')}</Badge>;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Payroll</h1>
          <p className="text-muted-foreground">Generate and manage employee payroll.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline"><Download className="mr-2 h-4 w-4" />Export</Button>
          <Button onClick={() => setShowGenerateDialog(true)}>
            <Calculator className="mr-2 h-4 w-4" />Generate Payroll
          </Button>
        </div>
      </div>

      {/* Summary */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Employees</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold">{formatNumber(summary.totalEmployees || 0)}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Gross Pay</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold">{formatCurrency(summary.totalGross || 0)}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Deductions</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold text-red-600">{formatCurrency(summary.totalDeductions || 0)}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Net Pay</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold text-green-600">{formatCurrency(summary.totalNetPay || 0)}</div></CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Tabs value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1); }}>
        <TabsList>
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="DRAFT">Draft</TabsTrigger>
          <TabsTrigger value="APPROVED">Approved</TabsTrigger>
          <TabsTrigger value="PAID">Paid</TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Table */}
      {isLoading ? (
        <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}</div>
      ) : (
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Period</TableHead>
                <TableHead>Employee</TableHead>
                <TableHead>Department</TableHead>
                <TableHead className="text-right">Basic Salary</TableHead>
                <TableHead className="text-right">Overtime</TableHead>
                <TableHead className="text-right">Tax</TableHead>
                <TableHead className="text-right">Net Pay</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-[80px]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payrolls.map((p: any) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">{p.period}</TableCell>
                  <TableCell>{p.employee?.firstName} {p.employee?.lastName}</TableCell>
                  <TableCell>{p.employee?.department?.name || '—'}</TableCell>
                  <TableCell className="text-right">{formatCurrency(p.basicSalary)}</TableCell>
                  <TableCell className="text-right">{formatCurrency(p.overtimePay)}</TableCell>
                  <TableCell className="text-right text-red-600">{formatCurrency(p.taxAmount)}</TableCell>
                  <TableCell className="text-right font-bold text-green-600">{formatCurrency(p.netPay)}</TableCell>
                  <TableCell>{getStatusBadge(p.status)}</TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" title="View" onClick={() => router.push(`/dashboard/hrm/payroll/${p.id}`)}>
                        <Eye className="h-4 w-4" />
                      </Button>
                      {p.status === 'DRAFT' && (
                        <Button variant="ghost" size="icon" title="Process" onClick={() => processMutation.mutate(p.id)}>
                          <CreditCard className="h-4 w-4" />
                        </Button>
                      )}
                      {p.status === 'PENDING_APPROVAL' && (
                        <Button variant="ghost" size="icon" title="Approve" onClick={() => approveMutation.mutate(p.id)}>
                          <CheckCircle className="h-4 w-4 text-green-500" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {payrolls.length === 0 && (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                    No payroll records found. Generate payroll for a period to get started.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Pagination */}
      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">Showing {((page - 1) * take) + 1} to {Math.min(page * take, pagination.total)} of {pagination.total}</p>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page <= 1}><ChevronLeft className="h-4 w-4" />Prev</Button>
            <span className="text-sm">{page} / {pagination.totalPages}</span>
            <Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= pagination.totalPages}>Next<ChevronRight className="h-4 w-4" /></Button>
          </div>
        </div>
      )}

      {/* Generate Payroll Dialog */}
      <Dialog open={showGenerateDialog} onOpenChange={setShowGenerateDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Generate Payroll</DialogTitle>
            <DialogDescription>
              Generate payroll for all active employees for a specific period.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Payroll Period</Label>
              <Select value={payrollPeriod} onValueChange={setPayrollPeriod}>
                <SelectTrigger>
                  <SelectValue placeholder="Select period" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="2024-01">January 2024</SelectItem>
                  <SelectItem value="2024-02">February 2024</SelectItem>
                  <SelectItem value="2024-03">March 2024</SelectItem>
                  <SelectItem value="2024-04">April 2024</SelectItem>
                  <SelectItem value="2024-05">May 2024</SelectItem>
                  <SelectItem value="2024-06">June 2024</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowGenerateDialog(false)}>Cancel</Button>
            <Button
              onClick={() => generateMutation.mutate({ period: payrollPeriod })}
              disabled={!payrollPeriod || generateMutation.isPending}
            >
              {generateMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Generate Payroll
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}