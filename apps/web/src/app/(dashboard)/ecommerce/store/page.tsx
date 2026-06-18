'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/auth.store';
import { apiClient } from '@/lib/api-client';
import { formatCurrency, formatNumber, formatDate, cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from '@/components/ui/card';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { toast } from 'sonner';
import {
  Store, Plus, ExternalLink, Pencil, Trash2, Eye, Settings,
  Globe, ShoppingBag, Package, QrCode, MessageCircle, Loader2,
  Copy, Check, Image, Upload, Palette, Smartphone, Monitor,
  TrendingUp, DollarSign, Users,
} from 'lucide-react';

export default function EcommerceStorePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { tenant } = useAuthStore();

  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [newStore, setNewStore] = useState({ name: '', slug: '', description: '' });
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const { data: storesData, isLoading } = useQuery({
    queryKey: ['stores', tenant?.id],
    queryFn: async () => {
      const response = await apiClient.get('/v1/ecommerce/stores');
      return response.data || [];
    },
    enabled: !!tenant?.id,
  });

  const { data: stats } = useQuery({
    queryKey: ['ecommerce-stats', tenant?.id],
    queryFn: async () => {
      const response = await apiClient.get('/v1/ecommerce/stats');
      return response.data;
    },
    enabled: !!tenant?.id,
  });

  const stores = Array.isArray(storesData) ? storesData : [];

  const createMutation = useMutation({
    mutationFn: (data: any) => apiClient.post('/v1/ecommerce/stores', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stores'] });
      setShowCreateDialog(false);
      setNewStore({ name: '', slug: '', description: '' });
      toast.success('Store created!');
    },
    onError: (e: any) => toast.error(e.response?.data?.error?.message || 'Failed to create store.'),
  });

  const publishMutation = useMutation({
    mutationFn: (id: string) => apiClient.post(`/v1/ecommerce/stores/${id}/publish`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stores'] });
      toast.success('Store published!');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/v1/ecommerce/stores/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stores'] });
      toast.success('Store deleted.');
    },
  });

  const handleCopyUrl = (slug: string) => {
    const url = `https://${slug}.intelliwave.app`;
    navigator.clipboard.writeText(url);
    setCopiedUrl(slug);
    toast.success('URL copied!');
    setTimeout(() => setCopiedUrl(null), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Online Store</h1>
          <p className="text-muted-foreground">Create and manage your online storefront.</p>
        </div>
        <Button onClick={() => setShowCreateDialog(true)}>
          <Plus className="mr-2 h-4 w-4" />Create Store
        </Button>
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Total Orders</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold">{formatNumber(stats?.totalOrders || 0)}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Revenue</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold text-green-600">{formatCurrency(stats?.totalRevenue || 0)}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Products Listed</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold">{formatNumber(stats?.productsListed || 0)}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Pending Orders</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold text-amber-500">{formatNumber(stats?.pendingOrders || 0)}</div></CardContent>
        </Card>
      </div>

      {/* Stores List */}
      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      ) : stores.length === 0 ? (
        <Card>
          <CardContent className="py-20 text-center">
            <Store className="mx-auto h-12 w-12 text-muted-foreground" />
            <h3 className="mt-4 text-lg font-semibold">No stores yet</h3>
            <p className="mt-2 text-muted-foreground">Create your first online store to start selling online.</p>
            <Button className="mt-4" onClick={() => setShowCreateDialog(true)}>
              <Plus className="mr-2 h-4 w-4" />Create Store
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {stores.map((store: any) => (
            <Card key={store.id} className={cn(!store.isPublished && 'opacity-70')}>
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      {store.name}
                      {store.isPublished ? (
                        <Badge variant="default" className="text-xs">Published</Badge>
                      ) : (
                        <Badge variant="secondary" className="text-xs">Draft</Badge>
                      )}
                    </CardTitle>
                    <CardDescription className="mt-1">
                      <button
                        className="flex items-center gap-1 text-primary hover:underline"
                        onClick={() => handleCopyUrl(store.slug)}
                      >
                        <Globe className="h-3 w-3" />
                        {store.slug}.intelliwave.app
                        {copiedUrl === store.slug ? (
                          <Check className="h-3 w-3 text-green-500" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                    </CardDescription>
                  </div>
                  {store.logo ? (
                    <img src={store.logo} alt={store.name} className="h-12 w-12 rounded-lg object-cover" />
                  ) : (
                    <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-muted">
                      <Store className="h-6 w-6 text-muted-foreground" />
                    </div>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {store.description && (
                  <p className="text-sm text-muted-foreground mb-4 line-clamp-2">{store.description}</p>
                )}
                <div className="flex items-center gap-4 text-sm text-muted-foreground mb-4">
                  <span className="flex items-center gap-1"><Package className="h-3 w-3" /> {store._count?.products || 0} products</span>
                  <span className="flex items-center gap-1"><ShoppingBag className="h-3 w-3" /> {store._count?.orders || 0} orders</span>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={() => router.push(`/dashboard/ecommerce/store/${store.id}`)}
                  >
                    <Settings className="mr-1 h-4 w-4" />Manage
                  </Button>
                  {store.isPublished ? (
                    <Button variant="outline" size="sm" className="flex-1" asChild>
                      <a href={`https://${store.slug}.intelliwave.app`} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="mr-1 h-4 w-4" />Visit
                      </a>
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      className="flex-1"
                      onClick={() => publishMutation.mutate(store.id)}
                    >
                      <Globe className="mr-1 h-4 w-4" />Publish
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive"
                    onClick={() => deleteMutation.mutate(store.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Quick Actions */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="cursor-pointer hover:bg-muted/50 transition-colors" onClick={() => router.push('/dashboard/ecommerce/qr-codes')}>
          <CardContent className="flex items-center gap-4 py-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10">
              <QrCode className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h3 className="font-semibold">QR Ordering</h3>
              <p className="text-sm text-muted-foreground">Generate QR codes for tables & menus</p>
            </div>
          </CardContent>
        </Card>
        <Card className="cursor-pointer hover:bg-muted/50 transition-colors" onClick={() => router.push('/dashboard/ecommerce/whatsapp')}>
          <CardContent className="flex items-center gap-4 py-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-green-500/10">
              <MessageCircle className="h-6 w-6 text-green-500" />
            </div>
            <div>
              <h3 className="font-semibold">WhatsApp Orders</h3>
              <p className="text-sm text-muted-foreground">Set up WhatsApp ordering</p>
            </div>
          </CardContent>
        </Card>
        <Card className="cursor-pointer hover:bg-muted/50 transition-colors" onClick={() => router.push('/dashboard/ecommerce/marketplace')}>
          <CardContent className="flex items-center gap-4 py-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-blue-500/10">
              <Globe className="h-6 w-6 text-blue-500" />
            </div>
            <div>
              <h3 className="font-semibold">Marketplaces</h3>
              <p className="text-sm text-muted-foreground">Sell on Jumia, Amazon & more</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Create Store Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Online Store</DialogTitle>
            <DialogDescription>
              Set up your online storefront to start selling your products online.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="storeName">Store Name</Label>
              <Input
                id="storeName"
                placeholder="My Store"
                value={newStore.name}
                onChange={(e) => {
                  setNewStore({ ...newStore, name: e.target.value });
                  const slug = e.target.value
                    .toLowerCase()
                    .replace(/[^a-z0-9\s-]/g, '')
                    .replace(/\s+/g, '-')
                    .replace(/-+/g, '-')
                    .trim();
                  setNewStore((prev) => ({ ...prev, slug }));
                }}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="storeSlug">Store URL</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="storeSlug"
                  placeholder="my-store"
                  value={newStore.slug}
                  onChange={(e) => setNewStore({ ...newStore, slug: e.target.value })}
                />
                <span className="text-sm text-muted-foreground">.intelliwave.app</span>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="storeDescription">Description</Label>
              <Textarea
                id="storeDescription"
                placeholder="Describe your store..."
                value={newStore.description}
                onChange={(e) => setNewStore({ ...newStore, description: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreateDialog(false)}>Cancel</Button>
            <Button
              onClick={() => createMutation.mutate(newStore)}
              disabled={!newStore.name || !newStore.slug || createMutation.isPending}
            >
              {createMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Create Store
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}