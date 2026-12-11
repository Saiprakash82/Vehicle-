/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { apiRequest, setAuthToken } from './api';
import type { AuthStatus, AuthUser, NotificationItem, ThemeMode } from './types';
import { PublicPortal } from './components/PublicPortal';
import { PublicTracker } from './components/PublicTracker';
import { AuthModal } from './components/AuthModal';
import { WorkspaceLayout, type WorkspaceTab } from './components/WorkspaceLayout';
import { AnalyticsView } from './views/AnalyticsView';
import { BookingsView } from './views/BookingsView';
import { VehiclesView } from './views/VehiclesView';
import { MechanicsView } from './views/MechanicsView';
import { InventoryView } from './views/InventoryView';
import { InspectionsView } from './views/InspectionsView';
import { BillingView } from './views/BillingView';
import { EngagementView } from './views/EngagementView';
import { AssistantView } from './views/AssistantView';

function readInitialTrackParam(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const token = params.get('track');
  return token && token.trim() ? token.trim().toUpperCase() : null;
}

function readInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem('hornet95-theme');
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore storage access issues
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => readInitialTheme());
  const [authStatus, setAuthStatus] = useState<AuthStatus>({
    adminConfigured: false,
    requiresFirstRunClaim: true,
    envPasscodeActive: false,
    demoAdminAvailable: true,
  });
  const [user, setUser] = useState<AuthUser | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'admin' | 'client-login' | 'client-register' | undefined>(
    undefined
  );
  const [activeTrackToken, setActiveTrackToken] = useState<string | null>(() => readInitialTrackParam());
  const [viewingPublicWhileAuthed, setViewingPublicWhileAuthed] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('analytics');
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem('hornet95-theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  function toggleTheme() {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }

  async function refreshAuthStatus() {
    try {
      const status = await apiRequest<AuthStatus>('/api/auth/status');
      setAuthStatus(status);
    } catch {
      // ignore transient error
    }
  }

  async function refreshUnreadNotifications() {
    try {
      const res = await apiRequest<{ notifications: NotificationItem[] }>('/api/notifications');
      setUnreadCount(res.notifications.filter((n) => !n.readStatus).length);
    } catch {
      setUnreadCount(0);
    }
  }

  useEffect(() => {
    refreshAuthStatus();
  }, []);

  useEffect(() => {
    if (user) {
      refreshUnreadNotifications();
    } else {
      setUnreadCount(0);
    }
  }, [user]);

  function openTracker(token: string) {
    const clean = token.trim().toUpperCase();
    setActiveTrackToken(clean);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('track', clean);
      window.history.replaceState({}, '', url.toString());
    }
  }

  function closeTracker() {
    setActiveTrackToken(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('track');
      window.history.replaceState({}, '', url.toString());
    }
  }

  function handleAuthenticated(authedUser: AuthUser) {
    setUser(authedUser);
    setShowAuthModal(false);
    setViewingPublicWhileAuthed(false);
    closeTracker();
    setActiveTab(authedUser.role === 'ADMIN' ? 'analytics' : 'bookings');
    refreshAuthStatus();
  }

  function handleSignOut() {
    setAuthToken(null);
    setUser(null);
    setViewingPublicWhileAuthed(false);
    closeTracker();
    refreshAuthStatus();
  }

  function openAuth(mode?: 'admin' | 'client-login' | 'client-register') {
    if (user) {
      setViewingPublicWhileAuthed(false);
      closeTracker();
      return;
    }
    setAuthModalMode(mode);
    setShowAuthModal(true);
  }

  // 1. Public QR Service Tracker (highest priority when ?track=... or opened via QR Slip)
  if (activeTrackToken) {
    return (
      <>
        <PublicTracker
          initialToken={activeTrackToken}
          theme={theme}
          onToggleTheme={toggleTheme}
          onBack={closeTracker}
          onOpenAuth={() => openAuth('admin')}
        />
        {showAuthModal && (
          <AuthModal
            authStatus={authStatus}
            initialMode={authModalMode}
            onClose={() => setShowAuthModal(false)}
            onAuthenticated={handleAuthenticated}
          />
        )}
      </>
    );
  }

  // 2. Public Portal (when not signed in, or when authenticated user previews the public portal)
  if (!user || viewingPublicWhileAuthed) {
    return (
      <>
        <PublicPortal
          authStatus={authStatus}
          theme={theme}
          onToggleTheme={toggleTheme}
          onTrackToken={openTracker}
          onOpenAuth={openAuth}
        />
        {showAuthModal && (
          <AuthModal
            authStatus={authStatus}
            initialMode={authModalMode}
            onClose={() => setShowAuthModal(false)}
            onAuthenticated={handleAuthenticated}
          />
        )}
      </>
    );
  }

  // 3. Authenticated Workspace (Admin Console or Client Portal)
  return (
    <WorkspaceLayout
      user={user}
      theme={theme}
      onToggleTheme={toggleTheme}
      activeTab={activeTab}
      unreadCount={unreadCount}
      onSelectTab={setActiveTab}
      onOpenPublicPortal={() => setViewingPublicWhileAuthed(true)}
      onSignOut={handleSignOut}
    >
      {activeTab === 'analytics' && user.role === 'ADMIN' && (
        <AnalyticsView theme={theme} onNavigate={(tab) => setActiveTab(tab as WorkspaceTab)} />
      )}
      {activeTab === 'bookings' && (
        <BookingsView user={user} onOpenPublicTracker={openTracker} />
      )}
      {activeTab === 'vehicles' && <VehiclesView user={user} />}
      {activeTab === 'mechanics' && user.role === 'ADMIN' && <MechanicsView />}
      {activeTab === 'inventory' && user.role === 'ADMIN' && <InventoryView />}
      {activeTab === 'inspections' && <InspectionsView user={user} />}
      {activeTab === 'billing' && <BillingView user={user} />}
      {activeTab === 'engagement' && (
        <EngagementView
          user={user}
          onUserUpdated={setUser}
          onNotificationsChanged={refreshUnreadNotifications}
        />
      )}
      {activeTab === 'assistant' && <AssistantView user={user} />}
    </WorkspaceLayout>
  );
}
