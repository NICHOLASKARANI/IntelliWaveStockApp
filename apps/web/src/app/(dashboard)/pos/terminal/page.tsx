'use client';

import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/auth.store';
import { apiClient } from '@/lib/api-client';
import { formatCurrency, cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import {
  ShoppingCart,
  Search,
  Plus,
  Minus,
  Trash2,
  CreditCard,
  Banknote,
  Smartphone,
  Receipt,
  User,
  Percent,
  Loader2,
  Barcode,
  Calculator,
  Printer,
  Mail,
  MessageSquare,
  X,
  ChevronRight,
  Package,
  AlertCircle,
} from 'lucide-react';

interface CartItem {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  barcode?: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  total: number;
  unit?: string;
  stock?: number;
}

interface Customer {
  id: string;
  firstName?: string;
  lastName?: string;
  companyName?: string;
  phone?: string;
}

export default function POSTerminalPage() {
  const queryClient = useQueryClient();
  const { tenant, user } = useAuthStore();
  const barcodeInputRef = useRef<HTMLInputElement>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [discountType, setDiscountType] = useState<string>('');
  const [discountValue, setDiscountValue] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<string>('CASH');
  const [amountTendered, setAmountTendered] = useState<number>(0);
  const [showPaymentDialog, setShowPaymentDialog] = useState(false);
  const [showCustomerDialog, setShowCustomerDialog] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerResults, setCustomerResults] = useState<Customer[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [activeRegister, setActiveRegister] = useState<any>(null);
  const [showReceiptDialog, setShowReceiptDialog] = useState(false);
  const [lastSale, setLastSale] = useState<any>(null);

  // Search products
  const searchProducts = useCallback(async (query: string) => {
    if (!query || query.length < 2) {
      setSearchResults([]);
      return;
    }
    setIsSearching(true);
    try {
      const response = await apiClient.get(
        `/v1/inventory/search?q=${encodeURIComponent(query)}`,
      );
      setSearchResults(response.data?.data || []);
    } catch (error) {
      console.error('Search failed:', error);
    } finally {
      setIsSearching(false);
    }
  }, []);

  // Lookup by barcode
  const lookupBarcode = useCallback(async (barcode: string) => {
    try {
      const response = await apiClient.get(
        `/v1/inventory/products/barcode/${barcode}`,
      );
      const product = response.data;
      if (product) {
        addToCart(product);
        if (barcodeInputRef.current) {
          barcodeInputRef.current.value = '';
        }
      }
    } catch (error: any) {
      toast.error(error.response?.data?.error?.message || 'Product not found.');
    }
  }, []);

  // Get active cash register
  const { data: registers } = useQuery({
    queryKey: ['cash-registers', 'active'],
    queryFn: async () => {
      const response = await apiClient.get('/v1/pos/cash-registers/active');
      return response.data || [];
    },
    enabled: !!tenant?.id,
  });

  useEffect(() => {
    if (registers && registers.length > 0) {
      setActiveRegister(registers[0]);
    }
  }, [registers]);

  // Focus barcode input on mount
  useEffect(() => {
    if (barcodeInputRef.current) {
      barcodeInputRef.current.focus();
    }
  }, []);

  // Calculate cart totals
  const cartTotals = cart.reduce(
    (acc, item) => {
      acc.subtotal += item.total;
      acc.itemCount += item.quantity;
      return acc;
    },
    { subtotal: 0, itemCount: 0 },
  );

  const discountAmount =
    discountType === 'percentage'
      ? cartTotals.subtotal * (discountValue / 100)
      : discountValue;

  const taxRate = 16; // Default VAT
  const taxAmount = (cartTotals.subtotal - discountAmount) * (taxRate / 100);
  const grandTotal = cartTotals.subtotal - discountAmount + taxAmount;
  const change = amountTendered > grandTotal ? amountTendered - grandTotal : 0;

  // Add item to cart
  const addToCart = (product: any) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.productId === product.id);
      if (existing) {
        return prev.map((item) =>
          item.productId === product.id
            ? {
                ...item,
                quantity: item.quantity + 1,
                total: (item.quantity + 1) * item.unitPrice,
              }
            : item,
        );
      }
      return [
        ...prev,
        {
          id: `cart_${Date.now()}`,
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          barcode: product.barcode,
          quantity: 1,
          unitPrice: Number(product.sellingPrice),
          discount: 0,
          total: Number(product.sellingPrice),
          unit: product.unit?.symbol,
          stock: product.totalStock,
        },
      ];
    });
    setSearchQuery('');
    setSearchResults([]);
  };

  // Update item quantity
  const updateQuantity = (itemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.id === itemId
            ? {
                ...item,
                quantity: Math.max(0, item.quantity + delta),
                total: Math.max(0, item.quantity + delta) * item.unitPrice,
              }
            : item,
        )
        .filter((item) => item.quantity > 0),
    );
  };

  // Remove item from cart
  const removeItem = (itemId: string) => {
    setCart((prev) => prev.filter((item) => item.id !== itemId));
  };

  // Clear cart
  const clearCart = () => {
    setCart([]);
    setDiscountType('');
    setDiscountValue(0);
    setSelectedCustomer(null);
    setAmountTendered(0);
  };

  // Search customers
  const searchCustomers = async (query: string) => {
    if (!query || query.length < 2) {
      setCustomerResults([]);
      return;
    }
    try {
      const response = await apiClient.get(
        `/v1/crm/customers?search=${encodeURIComponent(query)}&take=10`,
      );
      setCustomerResults(response.data?.data || []);
    } catch (error) {
      console.error('Customer search failed:', error);
    }
  };

  // Process sale mutation
  const processSaleMutation = useMutation({
    mutationFn: async () => {
      return apiClient.post('/v1/pos/sales', {
        customerId: selectedCustomer?.id || null,
        cashRegisterId: activeRegister?.id || null,
        items: cart.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          discount: item.discount,
        })),
        discountType: discountType || undefined,
        discountValue: discountValue || undefined,
        paymentMethod,
        amountPaid: amountTendered,
      });
    },
    onSuccess: (response: any) => {
      setLastSale(response.data);
      setShowPaymentDialog(false);
      setShowReceiptDialog(true);
      queryClient.invalidateQueries({ queryKey: ['sales'] });
      queryClient.invalidateQueries({ queryKey: ['cash-registers'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      clearCart();
      toast.success('Sale completed successfully!');
    },
    onError: (error: any) => {
      toast.error(
        error.response?.data?.error?.message || 'Failed to process sale.',
      );
    },
  });

  // Quick amount buttons
  const quickAmounts = [
    grandTotal,
    Math.ceil(grandTotal / 100) * 100,
    Math.ceil(grandTotal / 500) * 500,
    Math.ceil(grandTotal / 1000) * 1000,
  ].filter((a, i, arr) => arr.indexOf(a) === i && a > 0);

  return (
    <div className="flex h-[calc(100vh-8rem)] gap-4">
      {/* Left - Product Search & Cart */}
      <div className="flex flex-1 flex-col gap-4">
        {/* Barcode Input */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Barcode className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              ref={barcodeInputRef}
              placeholder="Scan barcode or search products..."
              className="pl-10 text-lg"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const value = (e.target as HTMLInputElement).value.trim();
                  if (value) {
                    lookupBarcode(value);
                  }
                }
              }}
            />
          </div>
        </div>

        {/* Product Search */}
        <div className="relative">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search products by name, SKU..."
            className="pl-10"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              searchProducts(e.target.value);
            }}
          />
          {isSearching && (
            <Loader2 className="absolute right-3 top-3 h-4 w-4 animate-spin text-muted-foreground" />
          )}
        </div>

        {/* Search Results */}
        {searchResults.length > 0 && (
          <Card className="absolute z-50 mt-20 w-full max-w-2xl shadow-lg">
            <ScrollArea className="max-h-80">
              <div className="p-2">
                {searchResults.map((product) => (
                  <button
                    key={product.id}
                    className="flex w-full items-center gap-3 rounded-lg p-3 text-left hover:bg-muted"
                    onClick={() => addToCart(product)}
                  >
                    <Package className="h-8 w-8 text-muted-foreground" />
                    <div className="flex-1">
                      <p className="font-medium">{product.name}</p>
                      <p className="text-xs text-muted-foreground">
                        SKU: {product.sku} | Stock: {product.totalStock || 0}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold">
                        {formatCurrency(product.sellingPrice)}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </ScrollArea>
          </Card>
        )}

        {/* Cart Items */}
        <Card className="flex-1">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <ShoppingCart className="h-5 w-5" />
                Cart ({cart.length} items)
              </CardTitle>
              {cart.length > 0 && (
                <Button variant="ghost" size="sm" onClick={clearCart}>
                  <Trash2 className="mr-1 h-4 w-4" />
                  Clear
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <ScrollArea className="h-[calc(100vh-24rem)]">
              {cart.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
                  <ShoppingCart className="mb-4 h-12 w-12" />
                  <p>Cart is empty</p>
                  <p className="text-sm">
                    Scan barcode or search products to add items
                  </p>
                </div>
              ) : (
                <div className="divide-y">
                  {cart.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-3 p-3 hover:bg-muted/50"
                    >
                      <div className="flex-1">
                        <p className="font-medium">{item.productName}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.sku} × {formatCurrency(item.unitPrice)}
                          {item.unit ? ` / ${item.unit}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => updateQuantity(item.id, -1)}
                        >
                          <Minus className="h-3 w-3" />
                        </Button>
                        <span className="w-8 text-center font-medium">
                          {item.quantity}
                        </span>
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => updateQuantity(item.id, 1)}
                          disabled={item.stock !== undefined && item.quantity >= item.stock}
                        >
                          <Plus className="h-3 w-3" />
                        </Button>
                      </div>
                      <div className="w-24 text-right font-bold">
                        {formatCurrency(item.total)}
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive"
                        onClick={() => removeItem(item.id)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </CardContent>
        </Card>
      </div>

      {/* Right - Totals & Payment */}
      <div className="flex w-96 flex-col gap-4">
        {/* Customer */}
        <Card>
          <CardContent className="p-3">
            <button
              className="flex w-full items-center justify-between"
              onClick={() => setShowCustomerDialog(true)}
            >
              <div className="flex items-center gap-2">
                <User className="h-5 w-5 text-muted-foreground" />
                {selectedCustomer ? (
                  <div>
                    <p className="font-medium">
                      {selectedCustomer.firstName} {selectedCustomer.lastName}
                    </p>
                    {selectedCustomer.companyName && (
                      <p className="text-xs text-muted-foreground">
                        {selectedCustomer.companyName}
                      </p>
                    )}
                  </div>
                ) : (
                  <span className="text-muted-foreground">
                    Walk-in Customer
                  </span>
                )}
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </button>
          </CardContent>
        </Card>

        {/* Totals */}
        <Card className="flex-1">
          <CardContent className="space-y-4 p-4">
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Subtotal</span>
                <span>{formatCurrency(cartTotals.subtotal)}</span>
              </div>

              {discountAmount > 0 && (
                <div className="flex justify-between text-sm text-green-600">
                  <span>Discount</span>
                  <span>-{formatCurrency(discountAmount)}</span>
                </div>
              )}

              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">
                  Tax (VAT {taxRate}%)
                </span>
                <span>{formatCurrency(taxAmount)}</span>
              </div>

              <Separator />

              <div className="flex justify-between text-lg font-bold">
                <span>Total</span>
                <span>{formatCurrency(grandTotal)}</span>
              </div>
            </div>

            {/* Discount */}
            <div className="flex gap-2">
              <Select value={discountType} onValueChange={setDiscountType}>
                <SelectTrigger className="w-32">
                  <SelectValue placeholder="Discount" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">None</SelectItem>
                  <SelectItem value="percentage">%</SelectItem>
                  <SelectItem value="fixed">Fixed</SelectItem>
                </SelectContent>
              </Select>
              <Input
                type="number"
                placeholder="Value"
                value={discountValue || ''}
                onChange={(e) => setDiscountValue(Number(e.target.value))}
                disabled={!discountType}
                className="flex-1"
              />
            </div>

            {/* Payment Method */}
            <div className="space-y-2">
              <Label>Payment Method</Label>
              <div className="grid grid-cols-3 gap-2">
                <Button
                  variant={paymentMethod === 'CASH' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setPaymentMethod('CASH')}
                >
                  <Banknote className="mr-1 h-4 w-4" />
                  Cash
                </Button>
                <Button
                  variant={paymentMethod === 'MPESA' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setPaymentMethod('MPESA')}
                >
                  <Smartphone className="mr-1 h-4 w-4" />
                  M-Pesa
                </Button>
                <Button
                  variant={paymentMethod === 'CARD' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setPaymentMethod('CARD')}
                >
                  <CreditCard className="mr-1 h-4 w-4" />
                  Card
                </Button>
              </div>
            </div>

            {/* Amount Tendered */}
            {paymentMethod === 'CASH' && (
              <div className="space-y-2">
                <Label>Amount Tendered</Label>
                <Input
                  type="number"
                  placeholder="0.00"
                  value={amountTendered || ''}
                  onChange={(e) => setAmountTendered(Number(e.target.value))}
                  className="text-lg"
                />
                <div className="flex flex-wrap gap-1">
                  {quickAmounts.map((amount) => (
                    <Button
                      key={amount}
                      variant="outline"
                      size="sm"
                      onClick={() => setAmountTendered(amount)}
                    >
                      {formatCurrency(amount)}
                    </Button>
                  ))}
                </div>
                {change > 0 && (
                  <div className="rounded-lg bg-green-50 p-2 text-center dark:bg-green-950">
                    <p className="text-sm text-green-600 dark:text-green-400">
                      Change: {formatCurrency(change)}
                    </p>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Action Buttons */}
        <div className="space-y-2">
          {!activeRegister && (
            <div className="flex items-center gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-700 dark:bg-amber-950 dark:text-amber-400">
              <AlertCircle className="h-4 w-4" />
              Please open a cash register first.
            </div>
          )}

          <Button
            className="w-full text-lg font-bold"
            size="lg"
            disabled={
              cart.length === 0 ||
              isProcessing ||
              !activeRegister ||
              (paymentMethod === 'CASH' && amountTendered < grandTotal)
            }
            onClick={() => setShowPaymentDialog(true)}
          >
            {isProcessing ? (
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            ) : (
              <CreditCard className="mr-2 h-5 w-5" />
            )}
            Process Payment - {formatCurrency(grandTotal)}
          </Button>

          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" size="sm">
              <Printer className="mr-1 h-4 w-4" />
              Print
            </Button>
            <Button variant="outline" className="flex-1" size="sm">
              <Calculator className="mr-1 h-4 w-4" />
              Calculator
            </Button>
          </div>
        </div>
      </div>

      {/* Payment Confirmation Dialog */}
      <Dialog open={showPaymentDialog} onOpenChange={setShowPaymentDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Payment</DialogTitle>
            <DialogDescription>
              Please confirm the payment details before processing.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-lg bg-muted p-4">
              <div className="flex justify-between">
                <span>Total Amount</span>
                <span className="font-bold">{formatCurrency(grandTotal)}</span>
              </div>
              <div className="flex justify-between text-sm text-muted-foreground">
                <span>Payment Method</span>
                <span className="capitalize">{paymentMethod}</span>
              </div>
              {amountTendered > 0 && (
                <div className="flex justify-between text-sm text-muted-foreground">
                  <span>Amount Tendered</span>
                  <span>{formatCurrency(amountTendered)}</span>
                </div>
              )}
              {change > 0 && (
                <div className="flex justify-between text-sm text-green-600">
                  <span>Change</span>
                  <span>{formatCurrency(change)}</span>
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowPaymentDialog(false)}
            >
              Cancel
            </Button>
            <Button
              onClick={() => processSaleMutation.mutate()}
              disabled={processSaleMutation.isPending}
            >
              {processSaleMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Confirm & Process
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Receipt Dialog */}
      <Dialog open={showReceiptDialog} onOpenChange={setShowReceiptDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Sale Complete!</DialogTitle>
            <DialogDescription>
              Invoice: {lastSale?.invoiceNumber}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-lg bg-muted p-4 font-mono text-sm">
              <div className="text-center">
                <p className="font-bold">IntelliWaveStockApp</p>
                <p className="text-xs">Tax Invoice</p>
              </div>
              <Separator className="my-2" />
              <p>Invoice: {lastSale?.invoiceNumber}</p>
              <p>Date: {new Date().toLocaleString()}</p>
              <Separator className="my-2" />
              {cart.map((item) => (
                <div key={item.id} className="flex justify-between">
                  <span>
                    {item.productName} × {item.quantity}
                  </span>
                  <span>{formatCurrency(item.total)}</span>
                </div>
              ))}
              <Separator className="my-2" />
              <div className="flex justify-between font-bold">
                <span>TOTAL</span>
                <span>{formatCurrency(grandTotal)}</span>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => {
                  setShowReceiptDialog(false);
                  clearCart();
                }}
              >
                New Sale
              </Button>
              <Button
                variant="outline"
                className="flex-1"
              >
                <Printer className="mr-1 h-4 w-4" />
                Print
              </Button>
              <Button
                variant="outline"
                className="flex-1"
              >
                <Mail className="mr-1 h-4 w-4" />
                Email
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Customer Selection Dialog */}
      <Dialog open={showCustomerDialog} onOpenChange={setShowCustomerDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Select Customer</DialogTitle>
            <DialogDescription>
              Search for an existing customer or continue as walk-in.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Input
              placeholder="Search customers..."
              value={customerSearch}
              onChange={(e) => {
                setCustomerSearch(e.target.value);
                searchCustomers(e.target.value);
              }}
            />
            <ScrollArea className="max-h-60">
              <div className="space-y-1">
                <button
                  className="flex w-full items-center gap-3 rounded-lg p-3 text-left hover:bg-muted"
                  onClick={() => {
                    setSelectedCustomer(null);
                    setShowCustomerDialog(false);
                  }}
                >
                  <User className="h-5 w-5 text-muted-foreground" />
                  <span>Walk-in Customer</span>
                </button>
                {customerResults.map((customer) => (
                  <button
                    key={customer.id}
                    className="flex w-full items-center gap-3 rounded-lg p-3 text-left hover:bg-muted"
                    onClick={() => {
                      setSelectedCustomer(customer);
                      setShowCustomerDialog(false);
                    }}
                  >
                    <User className="h-5 w-5" />
                    <div>
                      <p className="font-medium">
                        {customer.firstName} {customer.lastName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {customer.phone || customer.companyName}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </ScrollArea>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}