'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { useUIStore } from '@/stores/ui.store';
import { Sidebar } from './sidebar';
import { Header } from './header';
import { AIAssistantPanel } from './ai-assistant-panel';

interface ShellProps {
  children: React.ReactNode;
  className?: string;
}

export function Shell({ children, className }: ShellProps) {
  const { sidebarCollapsed, aiCopilotOpen } = useUIStore();

  return (
    <div className="relative flex h-screen overflow-hidden">
      {/* Sidebar */}
      <Sidebar />

      {/* Main content area */}
      <div
        className={cn(
          'flex flex-1 flex-col overflow-hidden transition-all duration-300',
          sidebarCollapsed ? 'lg:ml-16' : 'lg:ml-64',
          aiCopilotOpen && 'lg:mr-96',
        )}
      >
        {/* Header */}
        <Header />

        {/* Page content */}
        <main
          className={cn(
            'flex-1 overflow-y-auto overflow-x-hidden',
            'bg-background p-4 md:p-6 lg:p-8',
            className,
          )}
        >
          {children}
        </main>
      </div>

      {/* AI Assistant Panel */}
      {aiCopilotOpen && <AIAssistantPanel />}
    </div>
  );
}