'use client';

import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/auth.store';
import { apiClient } from '@/lib/api-client';
import { formatCurrency, formatNumber, formatDate, timeAgo, cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import {
  TrendingUp, TrendingDown, DollarSign, ShoppingBag,
  Users, Package, CreditCard, FileText, ArrowUp,
  ArrowDown, Activity, Clock, AlertTriangle, ChevronRight,
  BarChart3, Sparkles, Target, Star, Zap, Bell, Settings,
  Download, RefreshCw, ExternalLink,
} from 'lucide-react';
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, ResponsiveContainer, RadialBarChart, RadialBar,
} from 'recharts';

const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#06B6D4', '#F97316'];

export default function DashboardPage() {
  const { tenant, user } = useAuthStore();
  const [period, setPeriod] = useState('today');

  const { data: dashboard, isLoading } = useQuery({
    queryKey: ['dashboard', tenant?.id, period],
    queryFn: async () => {
      const response = await apiClient.get(`/v1/analytics/dashboard?period=${period}`);
      return response.data;
    },
    enabled: !!tenant?.id,
    refetchInterval: 60000, // Refresh every minute
  });

  const kpis = dashboard?.kpis || [];
  const charts = dashboard?.charts || {};
  const recentActivity = dashboard?.recentActivity || [];
  const recentSales = dashboard?.recentSales || [];
  const inventorySummary = dashboard?.inventorySummary || {};
  const pendingOrders = dashboard?.pendingOrders || {};

  const getKPIIcon = (icon: string) => {
    const icons: Record<string, any> = {
      dollar: DollarSign,
      'shopping-bag': ShoppingBag,
      users: Users,
      'trending-up': TrendingUp,
      package: Package,
      'credit-card': CreditCard,
      'file-text': FileText,
    };
    const Icon = icons[icon] || Activity;
    return <Icon className="h-4 w-4" />;
  };

  const getActivityIcon = (type: string) => {
    switch (type) {
      case 'sale': return <ShoppingBag className="h-4 w-4 text-blue-500" />;
      case 'stock_movement': return <Package className="h-4 w-4 text-green-500" />;
      case 'customer': return <Users className="h-4 w-4 text-purple-500" />;
      case 'invoice': return <FileText className="h-4 w-4 text-orange-500" />;
      default: return <Activity className="h-4 w-4" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Welcome back, {user?.firstName} 👋
          </h1>
          <p className="text-muted-foreground">
            Here's what's happening with your business today.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger className="w-[150px]">
              <SelectValue placeholder="Period" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="today">Today</SelectItem>
              <SelectItem value="yesterday">Yesterday</SelectItem>
              <SelectItem value="week">This Week</SelectItem>
              <SelectItem value="month">This Month</SelectItem>
              <SelectItem value="year">This Year</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon">
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon">
            <Download className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {kpis.slice(0, 8).map((kpi: any, index: number) => (
            <Card key={index} className={cn(kpi.trend === 'up' && 'border-l-4 border-l-green-500', kpi.trend === 'down' && 'border-l-4 border-l-red-500')}>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {kpi.title}
                </CardTitle>
                <div className={cn('rounded-full p-2', kpi.color === 'blue' && 'bg-blue-100 dark:bg-blue-900/30', kpi.color === 'green' && 'bg-green-100 dark:bg-green-900/30', kpi.color === 'purple' && 'bg-purple-100 dark:bg-purple-900/30', kpi.color === 'orange' && 'bg-orange-100 dark:bg-orange-900/30', kpi.color === 'red' && 'bg-red-100 dark:bg-red-900/30')}>
                  {getKPIIcon(kpi.icon)}
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{kpi.value}</div>
                {kpi.change !== 0 && (
                  <p className={cn('text-xs flex items-center gap-1 mt-1', kpi.trend === 'up' ? 'text-green-600' : 'text-red-600')}>
                    {kpi.trend === 'up' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
                    {Math.abs(kpi.change).toFixed(1)}% vs previous period
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Sales Trends */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5" />
              Sales Trends
            </CardTitle>
            <CardDescription>Revenue over time</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-80" />
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={charts.salesTrends || []}>
                  <defs>
                    <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                  <XAxis dataKey="date" tick={{ fontSize: 12 }} className="text-muted-foreground" />
                  <YAxis tick={{ fontSize: 12 }} className="text-muted-foreground" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px',
                    }}
                    formatter={(value: any) => [`KES ${Number(value).toLocaleString()}`, 'Revenue']}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#3B82F6"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#colorRevenue)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Top Products */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="h-5 w-5" />
              Top Products
            </CardTitle>
            <CardDescription>Best selling products</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-80" />
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart
                  data={charts.topProducts || []}
                  layout="vertical"
                  margin={{ left: 100 }}
                >
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                  <XAxis type="number" tick={{ fontSize: 12 }} />
                  <YAxis type="category" dataKey="productName" tick={{ fontSize: 12 }} width={120} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px',
                    }}
                    formatter={(value: any) => [`KES ${Number(value).toLocaleString()}`, 'Revenue']}
                  />
                  <Bar dataKey="revenue" fill="#3B82F6" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Payment Methods Pie */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Payment Methods</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-64" />
            ) : (
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={charts.salesByPayment || []}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={90}
                    paddingAngle={2}
                    dataKey="total"
                    nameKey="method"
                    label={({ method, percentage }: any) => `${method?.replace('_', ' ')} (${percentage?.toFixed(1)}%)`}
                  >
                    {(charts.salesByPayment || []).map((entry: any, index: number) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value: any) => [`KES ${Number(value).toLocaleString()}`, 'Amount']} />
                </PieChart>
              </ResponsiveContainer>
            )}
            <div className="mt-4 space-y-2">
              {(charts.salesByPayment || []).map((item: any, index: number) => (
                <div key={item.method} className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <div className="h-3 w-3 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
                    <span>{item.method?.replace('_', ' ')}</span>
                  </div>
                  <span className="font-medium">{formatCurrency(item.total)}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Recent Activity */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-lg">Recent Activity</CardTitle>
            <Button variant="ghost" size="sm">
              View All <ChevronRight className="ml-1 h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : (
              <ScrollArea className="h-[350px]">
                <div className="space-y-4">
                  {recentActivity.map((activity: any) => (
                    <div key={activity.id} className="flex items-start gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted">
                        {getActivityIcon(activity.type)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{activity.title}</p>
                        <p className="text-xs text-muted-foreground truncate">{activity.description}</p>
                      </div>
                      <div className="flex-shrink-0 text-xs text-muted-foreground">
                        {timeAgo(activity.timestamp)}
                      </div>
                    </div>
                  ))}
                  {recentActivity.length === 0 && (
                    <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                      <Activity className="mb-2 h-8 w-8" />
                      <p className="text-sm">No recent activity</p>
                    </div>
                  )}
                </div>
              </ScrollArea>
            )}
          </CardContent>
        </Card>

        {/* Pending Items */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Pending Items</CardTitle>
            <CardDescription>Items requiring your attention</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {pendingOrders.pendingSales > 0 && (
                <div className="flex items-center justify-between rounded-lg bg-amber-50 dark:bg-amber-950/30 p-3">
                  <div className="flex items-center gap-3">
                    <ShoppingBag className="h-5 w-5 text-amber-600" />
                    <div>
                      <p className="text-sm font-medium">Pending Sales</p>
                      <p className="text-xs text-muted-foreground">{pendingOrders.pendingSales} sales awaiting completion</p>
                    </div>
                  </div>
                  <Badge variant="outline" className="text-amber-600 border-amber-600">{pendingOrders.pendingSales}</Badge>
                </div>
              )}
              {pendingOrders.pendingOnlineOrders > 0 && (
                <div className="flex items-center justify-between rounded-lg bg-blue-50 dark:bg-blue-950/30 p-3">
                  <div className="flex items-center gap-3">
                    <Globe className="h-5 w-5 text-blue-600" />
                    <div>
                      <p className="text-sm font-medium">Online Orders</p>
                      <p className="text-xs text-muted-foreground">{pendingOrders.pendingOnlineOrders} orders need processing</p>
                    </div>
                  </div>
                  <Badge variant="outline" className="text-blue-600 border-blue-600">{pendingOrders.pendingOnlineOrders}</Badge>
                </div>
              )}
              {pendingOrders.pendingInvoices > 0 && (
                <div className="flex items-center justify-between rounded-lg bg-red-50 dark:bg-red-950/30 p-3">
                  <div className="flex items-center gap-3">
                    <FileText className="h-5 w-5 text-red-600" />
                    <div>
                      <p className="text-sm font-medium">Unpaid Invoices</p>
                      <p className="text-xs text-muted-foreground">{pendingOrders.pendingInvoices} invoices outstanding</p>
                    </div>
                  </div>
                  <Badge variant="outline" className="text-red-600 border-red-600">{pendingOrders.pendingInvoices}</Badge>
                </div>
              )}
              {pendingOrders.pendingLeaveRequests > 0 && (
                <div className="flex items-center justify-between rounded-lg bg-purple-50 dark:bg-purple-950/30 p-3">
                  <div className="flex items-center gap-3">
                    <Users className="h-5 w-5 text-purple-600" />
                    <div>
                      <p className="text-sm font-medium">Leave Requests</p>
                      <p className="text-xs text-muted-foreground">{pendingOrders.pendingLeaveRequests} requests pending</p>
                    </div>
                  </div>
                  <Badge variant="outline" className="text-purple-600 border-purple-600">{pendingOrders.pendingLeaveRequests}</Badge>
                </div>
              )}
              {Object.values(pendingOrders).every((v: any) => !v) && (
                <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                  <CheckCircle className="mb-2 h-8 w-8 text-green-500" />
                  <p className="text-sm">All caught up!</p>
                  <p className="text-xs">No pending items to review.</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Quick Links */}
      <div className="grid gap-4 md:grid-cols-4">
        <Button variant="outline" className="h-auto py-6 flex flex-col gap-2" onClick={() => window.location.href = '/dashboard/pos/terminal'}>
          <ShoppingBag className="h-6 w-6" />
          <span>Open POS</span>
        </Button>
        <Button variant="outline" className="h-auto py-6 flex flex-col gap-2" onClick={() => window.location.href = '/dashboard/inventory/products/new'}>
          <Package className="h-6 w-6" />
          <span>Add Product</span>
        </Button>
        <Button variant="outline" className="h-auto py-6 flex flex-col gap-2" onClick={() => window.location.href = '/dashboard/accounting/invoices/new'}>
          <FileText className="h-6 w-6" />
          <span>Create Invoice</span>
        </Button>
        <Button variant="outline" className="h-auto py-6 flex flex-col gap-2" onClick={() => window.location.href = '/dashboard/ai-copilot'}>
          <Sparkles className="h-6 w-6" />
          <span>AI Copilot</span>
        </Button>
      </div>
    </div>
  );
}

// Missing import
import { CheckCircle, Globe } from 'lucide-react';