'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/auth.store';
import { apiClient } from '@/lib/api-client';
import { formatCurrency, formatNumber, formatDate, cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle,
} from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import {
  Check, Crown, Sparkles, Zap, Loader2, CreditCard, Calendar,
  Building2, Users, Package, HardDrive, ArrowUp, AlertCircle,
  Shield, Star, TrendingUp, Clock, Globe,
} from 'lucide-react';

const plans = [
  {
    id: 'free', name: 'Free', price: 0, tier: 'FREE',
    description: 'For small businesses just getting started',
    features: ['100 products', '3 users', '1 branch', 'Basic POS', 'Basic reports', '100 MB storage'],
    color: 'bg-gray-100 dark:bg-gray-800',
  },
  {
    id: 'starter', name: 'Starter', price: 999, tier: 'STARTER',
    description: 'For growing businesses with more needs',
    features: ['1,000 products', '10 users', '3 branches', 'Advanced POS', 'AI Copilot Basic', 'CRM', 'API access'],
    color: 'bg-blue-50 dark:bg-blue-950',
    popular: false,
  },
  {
    id: 'professional', name: 'Professional', price: 2999, tier: 'PROFESSIONAL',
    description: 'For established businesses wanting full power',
    features: ['10,000 products', '50 users', '10 branches', 'Full Accounting', 'HRM + Payroll', 'AI Copilot Full', 'E-commerce', 'Priority Support'],
    color: 'bg-primary/5 border-primary',
    popular: true,
    badge: 'Most Popular',
  },
  {
    id: 'enterprise', name: 'Enterprise', price: 9999, tier: 'ENTERPRISE',
    description: 'For large organizations with complex needs',
    features: ['100,000 products', '500 users', '100 branches', 'White Label', 'Custom Integrations', 'Dedicated Support', 'SLA Guarantee'],
    color: 'bg-purple-50 dark:bg-purple-950',
  },
];

export default function SubscriptionPage() {
  const queryClient = useQueryClient();
  const { tenant } = useAuthStore();
  const [showUpgradeDialog, setShowUpgradeDialog] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null);

  const { data: subscription, isLoading } = useQuery({
    queryKey: ['subscription', tenant?.id],
    queryFn: async () => {
      const response = await apiClient.get('/v1/payments/subscription');
      return response.data;
    },
    enabled: !!tenant?.id,
  });

  const upgradeMutation = useMutation({
    mutationFn: (planId: string) =>
      apiClient.post('/v1/payments/subscription/upgrade', { plan: planId, paymentMethod: 'MPESA' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subscription'] });
      setShowUpgradeDialog(false);
      toast.success('Subscription upgraded successfully!');
    },
    onError: (e: any) => toast.error(e.response?.data?.error?.message || 'Failed to upgrade.'),
  });

  const cancelMutation = useMutation({
    mutationFn: () => apiClient.post('/v1/payments/subscription/cancel'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subscription'] });
      toast.success('Subscription cancelled.');
    },
  });

  if (isLoading) {
    return <div className="space-y-6"><Skeleton className="h-48" /><Skeleton className="h-96" /></div>;
  }

  const currentTier = subscription?.tier || 'FREE';
  const usage = subscription?.usage || {};

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Subscription & Billing</h1>
        <p className="text-muted-foreground">Manage your plan, usage, and billing.</p>
      </div>

      {/* Current Plan */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                Current Plan
                <Badge variant="default">{subscription?.plan || 'Free'}</Badge>
              </CardTitle>
              <CardDescription>
                {subscription?.status === 'TRIAL'
                  ? `Trial ends in ${subscription.daysRemaining} days`
                  : subscription?.status === 'ACTIVE'
                  ? `Next payment: ${formatDate(subscription?.nextPaymentAt, 'short')}`
                  : 'No active subscription'}
              </CardDescription>
            </div>
            {subscription?.status === 'ACTIVE' && subscription?.tier !== 'ENTERPRISE' && (
              <Button variant="outline" onClick={() => cancelMutation.mutate()}>
                Cancel Plan
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-1"><Users className="h-4 w-4" /> Users</span>
                <span className="font-medium">{usage.users?.used || 0} / {subscription?.maxUsers || 3}</span>
              </div>
              <Progress value={Math.min(100, ((usage.users?.used || 0) / (subscription?.maxUsers || 3)) * 100)} />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-1"><Building2 className="h-4 w-4" /> Branches</span>
                <span className="font-medium">{usage.branches?.used || 0} / {subscription?.maxBranches || 1}</span>
              </div>
              <Progress value={Math.min(100, ((usage.branches?.used || 0) / (subscription?.maxBranches || 1)) * 100)} />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-1"><Package className="h-4 w-4" /> Products</span>
                <span className="font-medium">{usage.products?.used || 0} / {subscription?.maxProducts || 100}</span>
              </div>
              <Progress value={Math.min(100, ((usage.products?.used || 0) / (subscription?.maxProducts || 100)) * 100)} />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-1"><HardDrive className="h-4 w-4" /> Storage</span>
                <span className="font-medium">{usage.storageMb?.used || 0} MB / {subscription?.maxStorageMb || 100} MB</span>
              </div>
              <Progress value={Math.min(100, ((usage.storageMb?.used || 0) / (subscription?.maxStorageMb || 100)) * 100)} />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Plans Grid */}
      <div>
        <h2 className="text-2xl font-bold mb-6">Available Plans</h2>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {plans.map((plan) => {
            const isCurrent = currentTier === plan.tier;

            return (
              <Card
                key={plan.id}
                className={cn(
                  'relative flex flex-col',
                  plan.popular && 'border-primary shadow-lg',
                  isCurrent && 'ring-2 ring-primary',
                )}
              >
                {plan.badge && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <Badge className="bg-primary text-primary-foreground">{plan.badge}</Badge>
                  </div>
                )}
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    {plan.name}
                    {plan.tier === 'ENTERPRISE' && <Crown className="h-5 w-5 text-amber-500" />}
                  </CardTitle>
                  <CardDescription>{plan.description}</CardDescription>
                  <div className="mt-4">
                    <span className="text-3xl font-bold">
                      {plan.price === 0 ? 'Free' : formatCurrency(plan.price)}
                    </span>
                    {plan.price > 0 && <span className="text-muted-foreground"> /month</span>}
                  </div>
                </CardHeader>
                <CardContent className="flex-1">
                  <ul className="space-y-2">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-center gap-2 text-sm">
                        <Check className="h-4 w-4 text-green-500 flex-shrink-0" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                </CardContent>
                <CardFooter>
                  <Button
                    className="w-full"
                    variant={plan.popular ? 'default' : 'outline'}
                    disabled={isCurrent || plan.id === 'free'}
                    onClick={() => {
                      setSelectedPlan(plan.id);
                      setShowUpgradeDialog(true);
                    }}
                  >
                    {isCurrent ? 'Current Plan' : plan.price === 0 ? 'Downgrade' : 'Upgrade'}
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Billing History */}
      <Card>
        <CardHeader>
          <CardTitle>Billing History</CardTitle>
          <CardDescription>Your recent subscription payments.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            No billing history available yet. Your invoices will appear here.
          </p>
        </CardContent>
      </Card>

      {/* Upgrade Confirmation */}
      <Dialog open={showUpgradeDialog} onOpenChange={setShowUpgradeDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upgrade Subscription</DialogTitle>
            <DialogDescription>
              You are about to change your subscription plan.
              {selectedPlan && plans.find((p) => p.id === selectedPlan)?.price > 0
                ? ' Payment will be processed via M-Pesa.'
                : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {selectedPlan && (
              <div className="rounded-lg bg-muted p-4">
                <p className="font-medium">{plans.find((p) => p.id === selectedPlan)?.name} Plan</p>
                <p className="text-2xl font-bold mt-1">
                  {plans.find((p) => p.id === selectedPlan)?.price === 0
                    ? 'Free'
                    : formatCurrency(plans.find((p) => p.id === selectedPlan)?.price || 0) + '/month'}
                </p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowUpgradeDialog(false)}>Cancel</Button>
            <Button
              onClick={() => selectedPlan && upgradeMutation.mutate(selectedPlan)}
              disabled={upgradeMutation.isPending}
            >
              {upgradeMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirm Upgrade
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}