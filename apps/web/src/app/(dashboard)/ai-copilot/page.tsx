'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/auth.store';
import { apiClient } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';
import {
  Sparkles, Send, Plus, Trash2, Loader2, Bot, User, TrendingUp,
  Package, DollarSign, AlertTriangle, Lightbulb, ChevronDown,
  BarChart3, ShoppingBag, Users, Clock, Star, Zap, Brain,
  MessageSquare, RefreshCw, Copy, ThumbsUp, ThumbsDown,
} from 'lucide-react';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

interface ChatSession {
  id: string;
  title: string;
  model: string;
  messages: Message[];
  updatedAt: string;
}

export default function AICopilotPage() {
  const queryClient = useQueryClient();
  const { tenant, user } = useAuthStore();
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [streamingMessage, setStreamingMessage] = useState('');

  const { data: sessionsData, isLoading: sessionsLoading } = useQuery({
    queryKey: ['ai-sessions', tenant?.id],
    queryFn: async () => {
      const response = await apiClient.get('/v1/ai/copilot/sessions');
      return response.data || [];
    },
    enabled: !!tenant?.id,
  });

  const sessions: ChatSession[] = sessionsData || [];

  // Auto-scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [activeSessionId, streamingMessage]);

  const activeSession = sessions.find((s) => s.id === activeSessionId);
  const messages = activeSession?.messages || [];

  const sendMessage = async () => {
    if (!message.trim() || isSending) return;

    setIsSending(true);
    const userMessage = message;
    setMessage('');

    try {
      const response = await apiClient.post('/v1/ai/copilot/chat', {
        message: userMessage,
        sessionId: activeSessionId,
        context: 'dashboard',
      });

      // Refresh sessions to get updated messages
      await queryClient.invalidateQueries({ queryKey: ['ai-sessions'] });

      if (!activeSessionId) {
        setActiveSessionId(response.data?.sessionId);
      }
    } catch (error: any) {
      toast.error(error.response?.data?.error?.message || 'Failed to send message.');
    } finally {
      setIsSending(false);
    }
  };

  const createNewSession = async () => {
    try {
      const response = await apiClient.post('/v1/ai/copilot/sessions', {
        title: 'New Conversation',
      });
      setActiveSessionId(response.data?.id);
      queryClient.invalidateQueries({ queryKey: ['ai-sessions'] });
    } catch (error) {
      toast.error('Failed to create session.');
    }
  };

  const clearSession = async () => {
    if (!activeSessionId) return;
    try {
      await apiClient.post(`/v1/ai/copilot/sessions/${activeSessionId}/clear`);
      queryClient.invalidateQueries({ queryKey: ['ai-sessions'] });
      toast.success('Session cleared.');
    } catch (error) {
      toast.error('Failed to clear session.');
    }
  };

  const quickActions = [
    { label: 'Analyze Sales', icon: TrendingUp, action: 'analyze_sales', color: 'text-green-500' },
    { label: 'Inventory Check', icon: Package, action: 'analyze_inventory', color: 'text-blue-500' },
    { label: 'Business Summary', icon: BarChart3, action: 'business_summary', color: 'text-purple-500' },
    { label: 'Cash Flow', icon: DollarSign, action: 'analyze_cashflow', color: 'text-amber-500' },
    { label: 'Fraud Check', icon: AlertTriangle, action: 'fraud_check', color: 'text-red-500' },
    { label: 'Pricing Tips', icon: Lightbulb, action: 'pricing_tips', color: 'text-orange-500' },
  ];

  const handleQuickAction = async (action: string) => {
    setIsSending(true);
    try {
      const response = await apiClient.post(`/v1/ai/copilot/quick/${action}`, {});
      await queryClient.invalidateQueries({ queryKey: ['ai-sessions'] });
      if (!activeSessionId) {
        setActiveSessionId(response.data?.sessionId);
      }
    } catch (error) {
      toast.error('Failed to execute quick action.');
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="flex h-[calc(100vh-8rem)] gap-4">
      {/* Sidebar - Sessions */}
      <div className="hidden w-72 flex-col gap-2 lg:flex">
        <Button className="w-full" onClick={createNewSession}>
          <Plus className="mr-2 h-4 w-4" />New Chat
        </Button>

        <ScrollArea className="flex-1">
          <div className="space-y-1">
            {sessionsLoading ? (
              Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)
            ) : sessions.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No conversations yet.</p>
            ) : (
              sessions.map((session) => (
                <button
                  key={session.id}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors',
                    activeSessionId === session.id
                      ? 'bg-primary/10 text-primary'
                      : 'hover:bg-muted',
                  )}
                  onClick={() => setActiveSessionId(session.id)}
                >
                  <MessageSquare className="h-4 w-4 flex-shrink-0" />
                  <span className="flex-1 truncate">{session.title || 'Untitled'}</span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(session.updatedAt).toLocaleDateString()}
                  </span>
                </button>
              ))
            )}
          </div>
        </ScrollArea>

        {activeSessionId && (
          <Button variant="ghost" size="sm" className="text-destructive" onClick={clearSession}>
            <Trash2 className="mr-2 h-4 w-4" />Clear Chat
          </Button>
        )}
      </div>

      {/* Main Chat Area */}
      <div className="flex flex-1 flex-col">
        {/* Quick Actions */}
        {messages.length === 0 && (
          <div className="mb-6">
            <h2 className="mb-4 text-2xl font-bold">AI Copilot</h2>
            <p className="mb-4 text-muted-foreground">
              Your intelligent business assistant. Ask me anything about your business, or try a quick action:
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {quickActions.map((action) => (
                <Button
                  key={action.action}
                  variant="outline"
                  className="flex flex-col items-center gap-2 py-6 h-auto"
                  onClick={() => handleQuickAction(action.action)}
                  disabled={isSending}
                >
                  <action.icon className={cn('h-6 w-6', action.color)} />
                  <span className="text-xs">{action.label}</span>
                </Button>
              ))}
            </div>
          </div>
        )}

        {/* Messages */}
        <ScrollArea ref={scrollRef} className="flex-1 pr-4">
          <div className="space-y-6">
            {messages.map((msg, index) => (
              <div
                key={index}
                className={cn(
                  'flex gap-3',
                  msg.role === 'user' ? 'justify-end' : 'justify-start',
                )}
              >
                {msg.role === 'assistant' && (
                  <Avatar className="h-8 w-8 flex-shrink-0">
                    <AvatarFallback className="bg-primary/10">
                      <Bot className="h-4 w-4 text-primary" />
                    </AvatarFallback>
                  </Avatar>
                )}
                <div
                  className={cn(
                    'max-w-[80%] rounded-2xl px-4 py-3',
                    msg.role === 'user'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted',
                  )}
                >
                  <div className="prose prose-sm dark:prose-invert whitespace-pre-wrap">
                    {msg.content}
                  </div>
                  <div
                    className={cn(
                      'mt-1 text-xs',
                      msg.role === 'user' ? 'text-primary-foreground/70' : 'text-muted-foreground',
                    )}
                  >
                    {new Date(msg.timestamp).toLocaleTimeString()}
                  </div>
                </div>
                {msg.role === 'user' && (
                  <Avatar className="h-8 w-8 flex-shrink-0">
                    <AvatarFallback>
                      <User className="h-4 w-4" />
                    </AvatarFallback>
                  </Avatar>
                )}
              </div>
            ))}

            {/* Streaming message */}
            {isSending && streamingMessage && (
              <div className="flex gap-3">
                <Avatar className="h-8 w-8 flex-shrink-0">
                  <AvatarFallback className="bg-primary/10">
                    <Bot className="h-4 w-4 text-primary" />
                  </AvatarFallback>
                </Avatar>
                <div className="max-w-[80%] rounded-2xl bg-muted px-4 py-3">
                  <div className="whitespace-pre-wrap">{streamingMessage}</div>
                  <Loader2 className="mt-2 h-3 w-3 animate-spin text-muted-foreground" />
                </div>
              </div>
            )}

            {/* Loading indicator */}
            {isSending && !streamingMessage && (
              <div className="flex gap-3">
                <Avatar className="h-8 w-8 flex-shrink-0">
                  <AvatarFallback className="bg-primary/10">
                    <Bot className="h-4 w-4 text-primary" />
                  </AvatarFallback>
                </Avatar>
                <div className="rounded-2xl bg-muted px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span className="text-sm text-muted-foreground">Thinking...</span>
                  </div>
                </div>
              </div>
            )}

            {messages.length === 0 && !isSending && (
              <div className="flex flex-col items-center justify-center py-20">
                <Sparkles className="mb-4 h-12 w-12 text-muted-foreground" />
                <h3 className="text-lg font-semibold">How can I help you?</h3>
                <p className="text-sm text-muted-foreground">
                  Ask me about sales, inventory, customers, or anything business-related.
                </p>
              </div>
            )}
          </div>
        </ScrollArea>

        {/* Input Area */}
        <div className="mt-4 border-t pt-4">
          <div className="flex gap-2">
            <Input
              ref={inputRef}
              placeholder="Ask IntelliWave AI Copilot anything..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isSending}
              className="flex-1"
            />
            <Button onClick={sendMessage} disabled={!message.trim() || isSending} size="icon">
              {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </div>
          <p className="mt-2 text-xs text-center text-muted-foreground">
            IntelliWave AI Copilot may produce inaccurate information. Verify important data.
          </p>
        </div>
      </div>
    </div>
  );
}