'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/stores/auth.store';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { getInitials } from '@/lib/utils';
import { apiClient } from '@/lib/api-client';
import {
  Building2,
  Check,
  ChevronsUpDown,
  Plus,
  Settings,
  Sparkles,
  Loader2,
} from 'lucide-react';

interface TenantInfo {
  id: string;
  name: string;
  slug: string;
  tier: string;
  status: string;
  logo?: string;
  role: string;
}

export function TenantSwitcher() {
  const router = useRouter();
  const { tenant, user, setTenant } = useAuthStore();
  const [tenants, setTenants] = useState<TenantInfo[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [newTenant, setNewTenant] = useState({ name: '', slug: '' });
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      fetchTenants();
    }
  }, [user]);

  const fetchTenants = async () => {
    setIsLoading(true);
    try {
      const response = await apiClient.get('/v1/users/me/tenants');
      setTenants(response.data);
    } catch (error) {
      console.error('Failed to fetch tenants:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSwitchTenant = async (tenantId: string) => {
    if (tenantId === tenant?.id) return;

    setIsLoading(true);
    try {
      const response = await apiClient.post('/v1/auth/switch-tenant', {
        tenantId,
      });

      // Update auth store
      useAuthStore.getState().setAuth(
        response.data.user,
        response.data.tenant,
        response.data.accessToken,
        response.data.refreshToken,
      );

      // Update API client
      apiClient.setAuth(
        response.data.accessToken,
        response.data.refreshToken,
        tenantId,
      );

      // Navigate to dashboard
      router.push('/dashboard');
      router.refresh();
    } catch (error) {
      console.error('Failed to switch tenant:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateTenant = async () => {
    if (!newTenant.name || !newTenant.slug) {
      setError('Please fill in all fields.');
      return;
    }

    setIsCreating(true);
    setError(null);

    try {
      const response = await apiClient.post('/v1/tenants', {
        name: newTenant.name,
        slug: newTenant.slug,
        email: user?.email,
      });

      // Switch to new tenant
      await handleSwitchTenant(response.data.id);
      setShowCreateDialog(false);
      setNewTenant({ name: '', slug: '' });
    } catch (err: any) {
      setError(err.response?.data?.error?.message || 'Failed to create tenant.');
    } finally {
      setIsCreating(false);
    }
  };

  const getTierBadge = (tier: string) => {
    const variants: Record<string, 'default' | 'secondary' | 'outline'> = {
      FREE: 'outline',
      STARTER: 'secondary',
      PROFESSIONAL: 'default',
      ENTERPRISE: 'default',
      UNLIMITED: 'default',
    };

    return (
      <Badge variant={variants[tier] || 'outline'} className="text-[10px]">
        {tier}
      </Badge>
    );
  };

  if (!tenant) {
    return (
      <Button variant="outline" size="sm" disabled>
        <Building2 className="mr-2 h-4 w-4" />
        No Organization
      </Button>
    );
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className="flex items-center gap-2 max-w-[240px]"
          >
            <Avatar className="h-6 w-6">
              <AvatarImage src={tenant.logo} alt={tenant.name} />
              <AvatarFallback className="text-[10px] bg-primary/10">
                {getInitials(tenant.name)}
              </AvatarFallback>
            </Avatar>
            <span className="truncate flex-1 text-left">{tenant.name}</span>
            {getTierBadge(tenant.tier)}
            <ChevronsUpDown className="h-3 w-3 ml-auto flex-shrink-0 text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-72" align="start">
          <DropdownMenuLabel className="font-normal">
            <div className="flex flex-col space-y-1">
              <p className="text-sm font-medium leading-none">Switch Organization</p>
              <p className="text-xs leading-none text-muted-foreground">
                Select or create an organization
              </p>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuGroup className="max-h-[300px] overflow-y-auto">
            {tenants.map((t) => (
              <DropdownMenuItem
                key={t.id}
                onClick={() => handleSwitchTenant(t.id)}
                className="flex items-center gap-3 py-2 cursor-pointer"
              >
                <Avatar className="h-8 w-8">
                  <AvatarImage src={t.logo} alt={t.name} />
                  <AvatarFallback className="text-xs bg-primary/10">
                    {getInitials(t.name)}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1">
                  <p className="text-sm font-medium">{t.name}</p>
                  <p className="text-xs text-muted-foreground">{t.role}</p>
                </div>
                {t.id === tenant.id && (
                  <Check className="h-4 w-4 text-primary" />
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => setShowCreateDialog(true)}
            className="flex items-center gap-2 cursor-pointer text-primary"
          >
            <Plus className="h-4 w-4" />
            Create New Organization
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => router.push('/dashboard/settings/organization')}
            className="flex items-center gap-2 cursor-pointer"
          >
            <Settings className="h-4 w-4" />
            Manage Organizations
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Create Tenant Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Create New Organization</DialogTitle>
            <DialogDescription>
              Create a new organization to manage separately. You can switch
              between organizations anytime.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="name">Organization Name</Label>
              <Input
                id="name"
                placeholder="My Company Ltd"
                value={newTenant.name}
                onChange={(e) => {
                  setNewTenant({ ...newTenant, name: e.target.value });
                  // Auto-generate slug
                  const slug = e.target.value
                    .toLowerCase()
                    .replace(/[^a-z0-9\s-]/g, '')
                    .replace(/\s+/g, '-')
                    .replace(/-+/g, '-')
                    .trim();
                  setNewTenant((prev) => ({ ...prev, slug }));
                }}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="slug">URL Slug</Label>
              <Input
                id="slug"
                placeholder="my-company-ltd"
                value={newTenant.slug}
                onChange={(e) =>
                  setNewTenant({ ...newTenant, slug: e.target.value })
                }
              />
              <p className="text-xs text-muted-foreground">
                Used for your organization URL: {newTenant.slug || '...'}
                .intelliwave.app
              </p>
            </div>
            {error && (
              <p className="text-sm text-destructive">{error}</p>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowCreateDialog(false)}
            >
              Cancel
            </Button>
            <Button onClick={handleCreateTenant} disabled={isCreating}>
              {isCreating ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              Create Organization
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}