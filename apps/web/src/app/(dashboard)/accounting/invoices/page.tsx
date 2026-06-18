'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/auth.store';
import { apiClient } from '@/lib/api-client';
import { formatCurrency, formatNumber, formatDate, cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import {
  Plus, Search, Download, MoreHorizontal, Eye, Pencil, Trash2,
  Send, CreditCard, FileText, AlertTriangle, TrendingUp,
  DollarSign, Loader2, ChevronLeft, ChevronRight, Clock, CheckCircle,
  XCircle, Filter,
} from 'lucide-react';

export default function InvoicesPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { tenant } = useAuthStore();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const take = 20;

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['invoices', tenant?.id, page, search, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams({
        skip: String((page - 1) * take),
        take: String(take),
      });
      if (search) params.set('search', search);
      if (statusFilter !== 'all') {
        if (statusFilter === 'overdue') {
          params.set('overdue', 'true');
        } else {
          params.set('status', statusFilter);
        }
      }
      const response = await apiClient.get(`/v1/accounting/invoices?${params.toString()}`);
      return response.data;
    },
    enabled: !!tenant?.id,
  });

  const invoices = data?.data || [];
  const summary = data?.summary || {};
  const pagination = data?.pagination;

  const voidMutation = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/v1/accounting/invoices/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      toast.success('Invoice voided.');
    },
    onError: (e: any) => toast.error(e.response?.data?.error?.message || 'Failed to void invoice.'),
  });

  const sendMutation = useMutation({
    mutationFn: (id: string) => apiClient.post(`/v1/accounting/invoices/${id}/send`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      toast.success('Invoice sent to customer.');
    },
  });

  const getStatusBadge = (status: string, isOverdue: boolean) => {
    if (isOverdue) return <Badge variant="destructive">Overdue</Badge>;
    const variants: Record<string, 'default' | 'secondary' | 'outline' | 'destructive'> = {
      DRAFT: 'secondary',
      SENT: 'default',
      PARTIALLY_PAID: 'outline',
      PAID: 'default',
      OVERDUE: 'destructive',
      CANCELLED: 'secondary',
      VOIDED: 'outline',
    };
    return <Badge variant={variants[status] || 'secondary'}>{status.replace('_', ' ')}</Badge>;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Invoices</h1>
          <p className="text-muted-foreground">Manage customer invoices and payments.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline"><Download className="mr-2 h-4 w-4" />Export</Button>
          <Button onClick={() => router.push('/dashboard/accounting/invoices/new')}>
            <Plus className="mr-2 h-4 w-4" />Create Invoice
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Total Invoiced</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold">{formatCurrency(summary.totalInvoiced || 0)}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Total Paid</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold text-green-600">{formatCurrency(summary.totalPaid || 0)}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Outstanding</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold text-amber-600">{formatCurrency(summary.totalOutstanding || 0)}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Overdue</CardTitle></CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{formatNumber(summary.overdueCount || 0)}</div>
            <p className="text-xs text-muted-foreground">invoices past due date</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex gap-2">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by invoice number or customer..."
            className="pl-8"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
        </div>
        <Tabs value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1); }}>
          <TabsList>
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="DRAFT">Draft</TabsTrigger>
            <TabsTrigger value="SENT">Sent</TabsTrigger>
            <TabsTrigger value="PAID">Paid</TabsTrigger>
            <TabsTrigger value="overdue">Overdue</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="space-y-2">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}</div>
      ) : invoices.length === 0 ? (
        <Card>
          <CardContent className="py-20 text-center">
            <FileText className="mx-auto h-12 w-12 text-muted-foreground" />
            <h3 className="mt-4 text-lg font-semibold">No invoices found</h3>
            <p className="mt-2 text-muted-foreground">{search ? 'Try a different search.' : 'Create your first invoice.'}</p>
            {!search && (
              <Button className="mt-4" onClick={() => router.push('/dashboard/accounting/invoices/new')}>
                <Plus className="mr-2 h-4 w-4" />Create Invoice
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice #</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Issue Date</TableHead>
                <TableHead>Due Date</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Balance</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-[80px]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoices.map((invoice: any) => (
                <TableRow
                  key={invoice.id}
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => router.push(`/dashboard/accounting/invoices/${invoice.id}`)}
                >
                  <TableCell className="font-mono font-medium">{invoice.invoiceNumber}</TableCell>
                  <TableCell>
                    {invoice.customer
                      ? `${invoice.customer.firstName || ''} ${invoice.customer.lastName || ''}`.trim() || invoice.customer.companyName
                      : '—'}
                  </TableCell>
                  <TableCell>{formatDate(invoice.issueDate, 'short')}</TableCell>
                  <TableCell>
                    <span className={cn(invoice.isOverdue && 'text-red-500 font-medium')}>
                      {formatDate(invoice.dueDate, 'short')}
                    </span>
                  </TableCell>
                  <TableCell className="text-right font-medium">{formatCurrency(invoice.total)}</TableCell>
                  <TableCell className="text-right">
                    <span className={cn(Number(invoice.balanceDue) > 0 && 'text-amber-500')}>
                      {formatCurrency(invoice.balanceDue)}
                    </span>
                  </TableCell>
                  <TableCell>{getStatusBadge(invoice.status, invoice.isOverdue)}</TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                        <Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={(e) => { e.stopPropagation(); router.push(`/dashboard/accounting/invoices/${invoice.id}`); }}>
                          <Eye className="mr-2 h-4 w-4" />View
                        </DropdownMenuItem>
                        {['DRAFT', 'SENT', 'OVERDUE'].includes(invoice.status) && (
                          <DropdownMenuItem onClick={(e) => { e.stopPropagation(); router.push(`/dashboard/accounting/invoices/${invoice.id}/edit`); }}>
                            <Pencil className="mr-2 h-4 w-4" />Edit
                          </DropdownMenuItem>
                        )}
                        {['DRAFT', 'SENT', 'OVERDUE'].includes(invoice.status) && (
                          <DropdownMenuItem onClick={(e) => { e.stopPropagation(); sendMutation.mutate(invoice.id); }}>
                            <Send className="mr-2 h-4 w-4" />Send
                          </DropdownMenuItem>
                        )}
                        {['SENT', 'PARTIALLY_PAID', 'OVERDUE'].includes(invoice.status) && (
                          <DropdownMenuItem onClick={(e) => { e.stopPropagation(); router.push(`/dashboard/accounting/invoices/${invoice.id}/payment`); }}>
                            <CreditCard className="mr-2 h-4 w-4" />Record Payment
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        {!['PAID', 'VOIDED'].includes(invoice.status) && (
                          <DropdownMenuItem className="text-destructive" onClick={(e) => { e.stopPropagation(); voidMutation.mutate(invoice.id); }}>
                            <XCircle className="mr-2 h-4 w-4" />Void
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Pagination */}
      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Showing {((page - 1) * take) + 1} to {Math.min(page * take, pagination.total)} of {pagination.total}
          </p>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page <= 1}>
              <ChevronLeft className="h-4 w-4" />Prev
            </Button>
            <span className="text-sm">{page} / {pagination.totalPages}</span>
            <Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= pagination.totalPages}>
              Next<ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}