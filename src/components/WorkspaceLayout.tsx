import { useState } from 'react';
import {
  BarChart3,
  CalendarClock,
  Car,
  Wrench,
  Package,
  ClipboardCheck,
  ReceiptText,
  Bell,
  MessageSquareText,
  LogOut,
  Menu,
  X,
  ExternalLink,
} from 'lucide-react';
import type { AuthUser, ThemeMode } from '../types';
import { ThemeToggle } from './ThemeToggle';

export type WorkspaceTab =
  | 'analytics'
  | 'bookings'
  | 'vehicles'
  | 'mechanics'
  | 'inventory'
  | 'inspections'
  | 'billing'
  | 'engagement'
  | 'assistant';

interface WorkspaceLayoutProps {
  user: AuthUser;
  theme: ThemeMode;
  onToggleTheme: () => void;
  activeTab: WorkspaceTab;
  unreadCount: number;
  onSelectTab: (tab: WorkspaceTab) => void;
  onOpenPublicPortal: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  section: string;
  adminOnly?: boolean;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'analytics', label: 'Analytics & KPIs', section: 'Overview', adminOnly: true, icon: BarChart3 },
  { id: 'bookings', label: 'Service Bookings', section: 'Operations', icon: CalendarClock },
  { id: 'vehicles', label: 'Vehicles (Car & Bike)', section: 'Operations', icon: Car },
  { id: 'mechanics', label: 'Mechanics & Bays', section: 'Operations', adminOnly: true, icon: Wrench },
  { id: 'inventory', label: 'Spare Parts Stock', section: 'Inventory', adminOnly: true, icon: Package },
  { id: 'inspections', label: 'Digital Inspections', section: 'Quality', icon: ClipboardCheck },
  { id: 'billing', label: 'Invoices & Reminders', section: 'Finance', icon: ReceiptText },
  { id: 'engagement', label: 'Notifications & Reviews', section: 'Customer', icon: Bell },
  { id: 'assistant', label: 'Technical Assistant', section: 'Tools', icon: MessageSquareText },
];

export function WorkspaceLayout({
  user,
  theme,
  onToggleTheme,
  activeTab,
  unreadCount,
  onSelectTab,
  onOpenPublicPortal,
  onSignOut,
  children,
}: WorkspaceLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || user.role === 'ADMIN');
  const currentNav = visibleNav.find((item) => item.id === activeTab) || visibleNav[0];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#11161C] dark:bg-[#0D1218] text-[#E2E6EA] border-r border-white/10">
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
        <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
          HORNET95
        </span>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 text-[#98A2B3] hover:text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-5 py-4 border-b border-white/10">
        <div className="text-xs font-semibold text-white truncate">{user.name}</div>
        <div className="text-[11px] font-mono text-[#98A2B3] mt-0.5 truncate">
          {user.role === 'ADMIN' ? 'Workshop Administrator' : 'Vehicle Owner Portal'} · {user.email}
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#D9531E] text-white'
                  : 'text-[#CBD5E1] hover:bg-white/8 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'engagement' && unreadCount > 0 && (
                <span className="font-mono text-[11px] font-semibold tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-white/10 space-y-1">
        <ThemeToggle theme={theme} onToggle={onToggleTheme} variant="dark-sidebar" />
        <button
          type="button"
          onClick={onOpenPublicPortal}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#98A2B3] hover:text-white hover:bg-white/8 rounded-md transition-colors whitespace-nowrap cursor-pointer"
        >
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          Public Portal &amp; QR Lookup
        </button>
        <button
          type="button"
          onClick={onSignOut}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#98A2B3] hover:text-white hover:bg-white/8 rounded-md transition-colors whitespace-nowrap cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8F9FA] dark:bg-[#0B0F14] text-[#11161C] dark:text-[#F1F5F9] flex transition-colors duration-150">
      <aside className="hidden lg:block w-64 shrink-0 fixed inset-y-0 left-0 z-30 no-print">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 max-w-[82vw] h-full shadow-2xl">{sidebarContent}</div>
          <div className="flex-1 bg-black/50" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-white dark:bg-[#0F141B] border-b border-[#E2E6EA] dark:border-[#242E3B] px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-[#475467] dark:text-[#94A3B8] hover:text-[#11161C] dark:hover:text-white cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs sm:text-sm text-[#667085] dark:text-[#94A3B8] truncate">
              <span>HORNET95</span>
              <span className="mx-2" aria-hidden="true">/</span>
              <span>{currentNav.section}</span>
              <span className="mx-2" aria-hidden="true">/</span>
              <span className="font-semibold text-[#11161C] dark:text-white">{currentNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onSelectTab('engagement')}
              className="text-xs font-medium text-[#475467] dark:text-[#CBD5E1] hover:text-[#11161C] dark:hover:text-white whitespace-nowrap cursor-pointer"
            >
              Alerts{unreadCount > 0 ? ` (${unreadCount})` : ''}
            </button>
            <ThemeToggle theme={theme} onToggle={onToggleTheme} showLabel />
            <button
              type="button"
              onClick={onSignOut}
              className="px-3 py-1.5 text-xs font-semibold text-[#11161C] dark:text-[#F1F5F9] bg-[#F2F4F7] dark:bg-[#1E2733] hover:bg-[#E4E7EC] dark:hover:bg-[#273242] rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
