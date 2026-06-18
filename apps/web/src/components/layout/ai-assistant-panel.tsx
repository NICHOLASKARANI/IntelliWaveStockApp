import React from 'react';
import { X, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useUIStore } from '@/stores/ui.store';

export function AIAssistantPanel() {
  const { setAICopilotOpen } = useUIStore();

  return (
    <div className="fixed right-0 top-0 z-50 h-full w-96 border-l bg-card shadow-lg">
      <div className="flex items-center justify-between border-b p-4">
        <h3 className="flex items-center gap-2 font-semibold">
          <Sparkles className="h-5 w-5 text-primary" />
          AI Copilot
        </h3>
        <Button variant="ghost" size="icon" onClick={() => setAICopilotOpen(false)}>
          <X className="h-4 w-4" />
        </Button>
      </div>
      <div className="p-4">
        <p className="text-sm text-muted-foreground">
          Ask me anything about your business, inventory, sales, or customers.
        </p>
      </div>
    </div>
  );
}
