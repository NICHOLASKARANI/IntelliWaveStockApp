'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useUIStore } from '@/stores/ui.store';
import { useAuthStore } from '@/stores/auth.store';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  Users,
  FileText,
  Users2,
  Truck,
  BarChart3,
  Settings,
  Sparkles,
  Store,
  CreditCard,
  ChevronDown,
  ChevronRight,
  LogOut,
  Plus,
  Building2,
  Warehouse,
  Tags,
  type LucideIcon,
} from 'lucide-react';

interface NavItem {
  title: string;
  href?: string;
  icon: LucideIcon;
  children?: NavItem[];
  permission?: string;
  badge?: string;
}

const navigationItems: NavItem[] = [
  {
    title: 'Dashboard',
    href: '/dashboard',
    icon: LayoutDashboard,
  },
  {
    title: 'Inventory',
    icon: Package,
    children: [
      { title: 'Products', href: '/dashboard/inventory/products', icon: Package },
      { title: 'Categories', href: '/dashboard/inventory/categories', icon: Tags },
      { title: 'Warehouses', href: '/dashboard/inventory/warehouses', icon: Warehouse },
      { title: 'Stock Movements', href: '/dashboard/inventory/movements', icon: Truck },
      { title: 'Stock Counts', href: '/dashboard/inventory/stock-counts', icon: FileText },
      { title: 'Batches & Expiry', href: '/dashboard/inventory/batches', icon: Package },
    ],
  },
  {
    title: 'Point of Sale',
    icon: ShoppingCart,
    children: [
      { title: 'POS Terminal', href: '/dashboard/pos/terminal', icon: ShoppingCart },
      { title: 'Sales History', href: '/dashboard/pos/sales', icon: FileText },
      { title: 'Cash Registers', href: '/dashboard/pos/cash-registers', icon: CreditCard },
      { title: 'Receipts', href: '/dashboard/pos/receipts', icon: FileText },
    ],
  },
  {
    title: 'CRM',
    icon: Users,
    children: [
      { title: 'Customers', href: '/dashboard/crm/customers', icon: Users },
      { title: 'Leads', href: '/dashboard/crm/leads', icon: Users2 },
      { title: 'Opportunities', href: '/dashboard/crm/opportunities', icon: BarChart3 },
      { title: 'Loyalty Programs', href: '/dashboard/crm/loyalty', icon: Sparkles },
    ],
  },
  {
    title: 'Accounting',
    icon: FileText,
    children: [
      { title: 'Chart of Accounts', href: '/dashboard/accounting/chart-of-accounts', icon: FileText },
      { title: 'Journal Entries', href: '/dashboard/accounting/journals', icon: FileText },
      { title: 'Invoices', href: '/dashboard/accounting/invoices', icon: FileText },
      { title: 'Expenses', href: '/dashboard/accounting/expenses', icon: CreditCard },
      { title: 'Tax Management', href: '/dashboard/accounting/taxes', icon: FileText },
      { title: 'Financial Reports', href: '/dashboard/accounting/reports', icon: BarChart3 },
    ],
  },
  {
    title: 'HRM',
    icon: Users2,
    children: [
      { title: 'Employees', href: '/dashboard/hrm/employees', icon: Users2 },
      { title: 'Attendance', href: '/dashboard/hrm/attendance', icon: FileText },
      { title: 'Leave Management', href: '/dashboard/hrm/leaves', icon: FileText },
      { title: 'Payroll', href: '/dashboard/hrm/payroll', icon: CreditCard },
    ],
  },
  {
    title: 'Procurement',
    icon: Truck,
    children: [
      { title: 'Suppliers', href: '/dashboard/procurement/suppliers', icon: Truck },
      { title: 'Purchase Orders', href: '/dashboard/procurement/purchase-orders', icon: FileText },
      { title: 'Goods Receipts', href: '/dashboard/procurement/goods-receipts', icon: Package },
    ],
  },
  {
    title: 'E-Commerce',
    icon: Store,
    children: [
      { title: 'Online Store', href: '/dashboard/ecommerce/store', icon: Store },
      { title: 'Orders', href: '/dashboard/ecommerce/orders', icon: ShoppingCart },
      { title: 'Integrations', href: '/dashboard/ecommerce/integrations', icon: Settings },
    ],
  },
  {
    title: 'AI Copilot',
    href: '/dashboard/ai-copilot',
    icon: Sparkles,
    badge: 'NEW',
  },
  {
    title: 'Analytics',
    href: '/dashboard/analytics',
    icon: BarChart3,
  },
  {
    title: 'Settings',
    icon: Settings,
    children: [
      { title: 'General', href: '/dashboard/settings/general', icon: Settings },
      { title: 'Organization', href: '/dashboard/settings/organization', icon: Building2 },
      { title: 'Branches', href: '/dashboard/settings/branches', icon: Building2 },
      { title: 'Users & Roles', href: '/dashboard/settings/users', icon: Users },
      { title: 'Payments', href: '/dashboard/settings/payments', icon: CreditCard },
      { title: 'Integrations', href: '/dashboard/settings/integrations', icon: Settings },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const { sidebarCollapsed } = useUIStore();
  const [expandedItems, setExpandedItems] = useState<string[]>([]);

  const toggleExpand = (title: string) => {
    setExpandedItems((prev) =>
      prev.includes(title)
        ? prev.filter((t) => t !== title)
        : [...prev, title],
    );
  };

  const isActive = (href: string) => {
    if (href === '/dashboard') return pathname === '/dashboard';
    return pathname.startsWith(href);
  };

  return (
    <aside
      className={cn(
        'fixed inset-y-0 left-0 z-50 flex flex-col border-r bg-card transition-all duration-300',
        sidebarCollapsed ? 'w-16' : 'w-64',
        'hidden lg:flex',
      )}
    >
      {/* Logo */}
      <div className="flex h-14 items-center border-b px-4">
        <Link
          href="/dashboard"
          className="flex items-center gap-2 font-semibold"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
            <Sparkles className="h-5 w-5 text-primary-foreground" />
          </div>
          {!sidebarCollapsed && (
            <span className="text-lg font-bold">
              IntelliWave
            </span>
          )}
        </Link>
      </div>

      {/* Navigation */}
      <ScrollArea className="flex-1 py-2">
        <TooltipProvider delayDuration={0}>
          <nav className="grid gap-1 px-2">
            {navigationItems.map((item) => (
              <SidebarItem
                key={item.title}
                item={item}
                collapsed={sidebarCollapsed}
                isActive={item.href ? isActive(item.href) : false}
                isExpanded={expandedItems.includes(item.title)}
                pathname={pathname}
                onToggle={() => toggleExpand(item.title)}
              />
            ))}
          </nav>
        </TooltipProvider>
      </ScrollArea>

      {/* Footer */}
      <div className="border-t p-2">
        <Button
          variant="ghost"
          className="w-full justify-start gap-2 text-muted-foreground"
          size="sm"
        >
          <LogOut className="h-4 w-4" />
          {!sidebarCollapsed && <span>Log out</span>}
        </Button>
      </div>
    </aside>
  );
}

interface SidebarItemProps {
  item: NavItem;
  collapsed: boolean;
  isActive: boolean;
  isExpanded: boolean;
  pathname: string;
  onToggle: () => void;
}

function SidebarItem({
  item,
  collapsed,
  isActive,
  isExpanded,
  pathname,
  onToggle,
}: SidebarItemProps) {
  const hasChildren = item.children && item.children.length > 0;
  const Icon = item.icon;

  if (hasChildren) {
    return (
      <div>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              onClick={onToggle}
              className={cn(
                'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                'hover:bg-muted hover:text-foreground',
                'text-muted-foreground',
                collapsed && 'justify-center px-2',
              )}
            >
              <Icon className="h-5 w-5 flex-shrink-0" />
              {!collapsed && (
                <>
                  <span className="flex-1 text-left">{item.title}</span>
                  {isExpanded ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )}
                </>
              )}
            </button>
          </TooltipTrigger>
          {collapsed && <TooltipContent side="right">{item.title}</TooltipContent>}
        </Tooltip>

        {!collapsed && isExpanded && (
          <div className="ml-4 mt-1 space-y-1 border-l pl-2">
            {item.children!.map((child) => (
              <Link
                key={child.title}
                href={child.href!}
                className={cn(
                  'flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors',
                  pathname === child.href
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <child.icon className="h-4 w-4 flex-shrink-0" />
                <span className="flex-1 truncate">{child.title}</span>
                {child.badge && (
                  <span className="ml-auto rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                    {child.badge}
                  </span>
                )}
              </Link>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Link
          href={item.href!}
          className={cn(
            'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
            isActive
              ? 'bg-primary/10 text-primary'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            collapsed && 'justify-center px-2',
          )}
        >
          <Icon className="h-5 w-5 flex-shrink-0" />
          {!collapsed && (
            <>
              <span className="flex-1">{item.title}</span>
              {item.badge && (
                <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                  {item.badge}
                </span>
              )}
            </>
          )}
        </Link>
      </TooltipTrigger>
      {collapsed && <TooltipContent side="right">{item.title}</TooltipContent>}
    </Tooltip>
  );
}