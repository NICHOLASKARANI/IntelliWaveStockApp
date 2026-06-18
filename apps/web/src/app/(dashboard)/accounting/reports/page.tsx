'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/auth.store';
import { apiClient } from '@/lib/api-client';
import { formatCurrency, formatNumber, formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  FileText, Download, TrendingUp, TrendingDown, DollarSign,
  BarChart3, PieChart, ArrowUp, ArrowDown, Loader2,
} from 'lucide-react';

export default function FinancialReportsPage() {
  const { tenant } = useAuthStore();
  const [reportType, setReportType] = useState('trial-balance');

  const { data, isLoading } = useQuery({
    queryKey: ['financial-report', reportType, tenant?.id],
    queryFn: async () => {
      const endpoint = reportType === 'trial-balance'
        ? '/v1/accounting/reports/trial-balance'
        : reportType === 'profit-loss'
        ? '/v1/accounting/reports/profit-loss'
        : reportType === 'balance-sheet'
        ? '/v1/accounting/reports/balance-sheet'
        : reportType === 'ar-aging'
        ? '/v1/accounting/reports/accounts-receivable'
        : '/v1/accounting/reports/accounts-payable';

      const response = await apiClient.get(endpoint);
      return response.data;
    },
    enabled: !!tenant?.id,
  });

  const renderTrialBalance = () => {
    const trialData = data?.data || [];
    if (!trialData.length) return <p className="text-center py-8 text-muted-foreground">No data available.</p>;

    return (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Code</TableHead>
            <TableHead>Account Name</TableHead>
            <TableHead>Type</TableHead>
            <TableHead className="text-right">Debit</TableHead>
            <TableHead className="text-right">Credit</TableHead>
            <TableHead className="text-right">Balance</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {trialData.map((account: any) => (
            <TableRow key={account.id}>
              <TableCell className="font-mono">{account.code}</TableCell>
              <TableCell>{account.name}</TableCell>
              <TableCell>{account.type}</TableCell>
              <TableCell className="text-right">{formatCurrency(account.debitBalance)}</TableCell>
              <TableCell className="text-right">{formatCurrency(account.creditBalance)}</TableCell>
              <TableCell className="text-right font-medium">
                <span className={account.balance >= 0 ? 'text-green-600' : 'text-red-600'}>
                  {formatCurrency(Math.abs(account.balance))}
                </span>
              </TableCell>
            </TableRow>
          ))}
          <TableRow className="font-bold border-t-2">
            <TableCell colSpan={3}>Totals</TableCell>
            <TableCell className="text-right">{formatCurrency(data?.summary?.totalDebits || 0)}</TableCell>
            <TableCell className="text-right">{formatCurrency(data?.summary?.totalCredits || 0)}</TableCell>
            <TableCell className="text-right">
              {data?.summary?.isBalanced ? (
                <span className="text-green-600">Balanced ✓</span>
              ) : (
                <span className="text-red-600">Unbalanced ✗</span>
              )}
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    );
  };

  const renderProfitLoss = () => {
    if (!data) return <p className="text-center py-8 text-muted-foreground">No data available.</p>;

    return (
      <div className="space-y-6">
        <Card>
          <CardHeader><CardTitle>Income</CardTitle></CardHeader>
          <CardContent>
            {data.income?.items?.map((item: any) => (
              <div key={item.id} className="flex justify-between py-1">
                <span>{item.name}</span>
                <span className="text-green-600">{formatCurrency(item.amount)}</span>
              </div>
            ))}
            <Separator className="my-2" />
            <div className="flex justify-between font-bold">
              <span>Total Income</span>
              <span className="text-green-600">{formatCurrency(data.income?.total || 0)}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Cost of Goods Sold</CardTitle></CardHeader>
          <CardContent>
            <div className="flex justify-between font-bold">
              <span>COGS</span>
              <span className="text-red-600">{formatCurrency(data.costOfGoodsSold || 0)}</span>
            </div>
            <Separator className="my-2" />
            <div className="flex justify-between font-bold">
              <span>Gross Profit</span>
              <span className={data.grossProfit >= 0 ? 'text-green-600' : 'text-red-600'}>
                {formatCurrency(data.grossProfit || 0)}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Operating Expenses</CardTitle></CardHeader>
          <CardContent>
            {data.expenses?.items?.map((item: any) => (
              <div key={item.id} className="flex justify-between py-1">
                <span>{item.name}</span>
                <span className="text-red-600">{formatCurrency(item.amount)}</span>
              </div>
            ))}
            <Separator className="my-2" />
            <div className="flex justify-between font-bold">
              <span>Total Expenses</span>
              <span className="text-red-600">{formatCurrency(data.expenses?.total || 0)}</span>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-muted">
          <CardHeader><CardTitle>Net Profit / Loss</CardTitle></CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-center">
              <span className={data.netProfit >= 0 ? 'text-green-600' : 'text-red-600'}>
                {formatCurrency(data.netProfit || 0)}
              </span>
            </div>
            <p className="text-center text-sm text-muted-foreground">
              {data.period?.start && `Period: ${formatDate(data.period.start, 'short')} - ${formatDate(data.period.end, 'short')}`}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  };

  const renderBalanceSheet = () => {
    if (!data) return <p className="text-center py-8 text-muted-foreground">No data available.</p>;

    return (
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-green-500" />Assets
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.assets?.items?.map((item: any) => (
              <div key={item.id} className="flex justify-between py-1 text-sm">
                <span>{item.name}</span>
                <span>{formatCurrency(Math.abs(item.balance))}</span>
              </div>
            ))}
            <Separator className="my-2" />
            <div className="flex justify-between font-bold">
              <span>Total Assets</span>
              <span>{formatCurrency(data.assets?.total || 0)}</span>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingDown className="h-5 w-5 text-red-500" />Liabilities
              </CardTitle>
            </CardHeader>
            <CardContent>
              {data.liabilities?.items?.map((item: any) => (
                <div key={item.id} className="flex justify-between py-1 text-sm">
                  <span>{item.name}</span>
                  <span>{formatCurrency(Math.abs(item.balance))}</span>
                </div>
              ))}
              <Separator className="my-2" />
              <div className="flex justify-between font-bold">
                <span>Total Liabilities</span>
                <span>{formatCurrency(data.liabilities?.total || 0)}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <DollarSign className="h-5 w-5 text-blue-500" />Equity
              </CardTitle>
            </CardHeader>
            <CardContent>
              {data.equity?.items?.map((item: any) => (
                <div key={item.id} className="flex justify-between py-1 text-sm">
                  <span>{item.name}</span>
                  <span>{formatCurrency(Math.abs(item.balance))}</span>
                </div>
              ))}
              <Separator className="my-2" />
              <div className="flex justify-between font-bold">
                <span>Total Equity</span>
                <span>{formatCurrency(data.equity?.total || 0)}</span>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="md:col-span-2">
          <Card className="bg-muted">
            <CardContent className="py-4">
              <div className="flex justify-between font-bold text-lg">
                <span>Total Liabilities + Equity</span>
                <span>{formatCurrency(data.totalLiabilitiesAndEquity || 0)}</span>
              </div>
              <p className="text-center text-sm mt-2">
                {data.isBalanced ? (
                  <span className="text-green-600">✓ Balance Sheet is balanced</span>
                ) : (
                  <span className="text-red-600">✗ Balance Sheet does not balance</span>
                )}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  };

  const renderARAging = () => {
    const aging = data?.aging || {};
    const invoices = data?.data || [];

    return (
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-5">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-xs font-medium">Current</CardTitle></CardHeader>
            <CardContent>
              <div className="text-lg font-bold">{formatCurrency(aging.current?.total || 0)}</div>
              <p className="text-xs text-muted-foreground">{aging.current?.count || 0} invoices</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-xs font-medium">1-30 Days</CardTitle></CardHeader>
            <CardContent>
              <div className="text-lg font-bold text-amber-500">{formatCurrency(aging.days1to30?.total || 0)}</div>
              <p className="text-xs text-muted-foreground">{aging.days1to30?.count || 0} invoices</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-xs font-medium">31-60 Days</CardTitle></CardHeader>
            <CardContent>
              <div className="text-lg font-bold text-orange-500">{formatCurrency(aging.days31to60?.total || 0)}</div>
              <p className="text-xs text-muted-foreground">{aging.days31to60?.count || 0} invoices</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-xs font-medium">61-90 Days</CardTitle></CardHeader>
            <CardContent>
              <div className="text-lg font-bold text-red-500">{formatCurrency(aging.days61to90?.total || 0)}</div>
              <p className="text-xs text-muted-foreground">{aging.days61to90?.count || 0} invoices</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-xs font-medium">90+ Days</CardTitle></CardHeader>
            <CardContent>
              <div className="text-lg font-bold text-red-700">{formatCurrency(aging.over90Days?.total || 0)}</div>
              <p className="text-xs text-muted-foreground">{aging.over90Days?.count || 0} invoices</p>
            </CardContent>
          </Card>
        </div>

        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice #</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Due Date</TableHead>
                <TableHead>Days Overdue</TableHead>
                <TableHead className="text-right">Balance</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoices.map((inv: any) => (
                <TableRow key={inv.id}>
                  <TableCell className="font-mono">{inv.invoiceNumber}</TableCell>
                  <TableCell>{inv.customerName}</TableCell>
                  <TableCell>{formatDate(inv.dueDate, 'short')}</TableCell>
                  <TableCell>
                    <Badge variant={inv.daysOverdue > 90 ? 'destructive' : inv.daysOverdue > 30 ? 'outline' : 'default'}>
                      {inv.daysOverdue} days
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right font-medium">{formatCurrency(inv.balanceDue)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Financial Reports</h1>
          <p className="text-muted-foreground">View and analyze your financial statements.</p>
        </div>
        <Button variant="outline"><Download className="mr-2 h-4 w-4" />Export Report</Button>
      </div>

      <Tabs value={reportType} onValueChange={setReportType}>
        <TabsList className="w-full max-w-2xl">
          <TabsTrigger value="trial-balance">Trial Balance</TabsTrigger>
          <TabsTrigger value="profit-loss">Profit & Loss</TabsTrigger>
          <TabsTrigger value="balance-sheet">Balance Sheet</TabsTrigger>
          <TabsTrigger value="ar-aging">A/R Aging</TabsTrigger>
          <TabsTrigger value="ap-aging">A/P Aging</TabsTrigger>
        </TabsList>
      </Tabs>

      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-96 w-full" />
        </div>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="capitalize">{reportType.replace('-', ' ')}</CardTitle>
            <CardDescription>
              {data?.asOfDate && `As of ${formatDate(data.asOfDate, 'long')}`}
              {data?.period && `Period: ${formatDate(data.period.start, 'short')} - ${formatDate(data.period.end, 'short')}`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {reportType === 'trial-balance' && renderTrialBalance()}
            {reportType === 'profit-loss' && renderProfitLoss()}
            {reportType === 'balance-sheet' && renderBalanceSheet()}
            {reportType === 'ar-aging' && renderARAging()}
            {reportType === 'ap-aging' && (
              <p className="text-center py-8 text-muted-foreground">Accounts Payable aging report will appear here.</p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}