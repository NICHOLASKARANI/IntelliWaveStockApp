import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';

type Theme = 'light' | 'dark' | 'system';

interface UIState {
  // Theme
  theme: Theme;
  setTheme: (theme: Theme) => void;

  // Sidebar
  sidebarOpen: boolean;
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;

  // Mobile menu
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;

  // Command palette
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;

  // Notifications panel
  notificationsOpen: boolean;
  setNotificationsOpen: (open: boolean) => void;

  // AI Copilot panel
  aiCopilotOpen: boolean;
  setAICopilotOpen: (open: boolean) => void;

  // Search
  searchQuery: string;
  setSearchQuery: (query: string) => void;

  // Breadcrumbs
  breadcrumbs: { label: string; href?: string }[];
  setBreadcrumbs: (breadcrumbs: { label: string; href?: string }[]) => void;

  // Global loading
  isGlobalLoading: boolean;
  setGlobalLoading: (loading: boolean) => void;

  // Tour/Onboarding
  showTour: boolean;
  setShowTour: (show: boolean) => void;

  // Toast queue
  toasts: Toast[];
  addToast: (toast: Omit<Toast, 'id'>) => void;
  removeToast: (id: string) => void;
}

interface Toast {
  id: string;
  title: string;
  description?: string;
  type: 'success' | 'error' | 'warning' | 'info';
  duration?: number;
}

export const useUIStore = create<UIState>()(
  persist(
    immer((set) => ({
      // Theme
      theme: 'system',
      setTheme: (theme) =>
        set((state) => {
          state.theme = theme;
        }),

      // Sidebar
      sidebarOpen: true,
      sidebarCollapsed: false,
      toggleSidebar: () =>
        set((state) => {
          state.sidebarCollapsed = !state.sidebarCollapsed;
        }),
      setSidebarOpen: (open) =>
        set((state) => {
          state.sidebarOpen = open;
        }),
      setSidebarCollapsed: (collapsed) =>
        set((state) => {
          state.sidebarCollapsed = collapsed;
        }),

      // Mobile menu
      mobileMenuOpen: false,
      setMobileMenuOpen: (open) =>
        set((state) => {
          state.mobileMenuOpen = open;
        }),

      // Command palette
      commandPaletteOpen: false,
      setCommandPaletteOpen: (open) =>
        set((state) => {
          state.commandPaletteOpen = open;
        }),

      // Notifications panel
      notificationsOpen: false,
      setNotificationsOpen: (open) =>
        set((state) => {
          state.notificationsOpen = open;
        }),

      // AI Copilot panel
      aiCopilotOpen: false,
      setAICopilotOpen: (open) =>
        set((state) => {
          state.aiCopilotOpen = open;
        }),

      // Search
      searchQuery: '',
      setSearchQuery: (query) =>
        set((state) => {
          state.searchQuery = query;
        }),

      // Breadcrumbs
      breadcrumbs: [],
      setBreadcrumbs: (breadcrumbs) =>
        set((state) => {
          state.breadcrumbs = breadcrumbs;
        }),

      // Global loading
      isGlobalLoading: false,
      setGlobalLoading: (loading) =>
        set((state) => {
          state.isGlobalLoading = loading;
        }),

      // Tour
      showTour: false,
      setShowTour: (show) =>
        set((state) => {
          state.showTour = show;
        }),

      // Toasts
      toasts: [],
      addToast: (toast) =>
        set((state) => {
          const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2)}`;
          state.toasts.push({ ...toast, id });
        }),
      removeToast: (id) =>
        set((state) => {
          state.toasts = state.toasts.filter((t) => t.id !== id);
        }),
    })),
    {
      name: 'intelliwave-ui',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        theme: state.theme,
        sidebarCollapsed: state.sidebarCollapsed,
      }),
    },
  ),
);