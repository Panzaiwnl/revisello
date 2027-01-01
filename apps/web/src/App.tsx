import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/app/auth-provider';
import { OrganizationProvider, useOrganization } from '@/app/organization-provider';
import { ThemeProvider } from '@/app/theme-provider';
import { Wordmark } from '@/components/brand/wordmark';
import { AppShell } from '@/components/layout/app-shell';

const LoginPage = lazy(() =>
  import('@/features/auth/login-page').then((m) => ({ default: m.LoginPage })),
);
const RegisterPage = lazy(() =>
  import('@/features/auth/register-page').then((m) => ({ default: m.RegisterPage })),
);
const ForgotPasswordPage = lazy(() =>
  import('@/features/auth/forgot-password-page').then((m) => ({ default: m.ForgotPasswordPage })),
);
const OnboardingPage = lazy(() =>
  import('@/features/auth/onboarding-page').then((m) => ({ default: m.OnboardingPage })),
);
const AcceptInvitePage = lazy(() =>
  import('@/features/auth/accept-invite-page').then((m) => ({ default: m.AcceptInvitePage })),
);
const PortalPage = lazy(() =>
  import('@/features/portal/portal-page').then((m) => ({ default: m.PortalPage })),
);
const PrivacyPage = lazy(() =>
  import('@/features/legal/privacy-page').then((m) => ({ default: m.PrivacyPage })),
);
const DataDeletionPage = lazy(() =>
  import('@/features/legal/data-deletion-page').then((m) => ({ default: m.DataDeletionPage })),
);
const DashboardPage = lazy(() =>
  import('@/features/dashboard/dashboard-page').then((m) => ({ default: m.DashboardPage })),
);
const ClientsPage = lazy(() =>
  import('@/features/clients/clients-page').then((m) => ({ default: m.ClientsPage })),
);
const ClientDetailPage = lazy(() =>
  import('@/features/clients/client-detail-page').then((m) => ({ default: m.ClientDetailPage })),
);
const CalendarPage = lazy(() =>
  import('@/features/contents/calendar-page').then((m) => ({ default: m.CalendarPage })),
);
const ContentDetailPage = lazy(() =>
  import('@/features/contents/content-detail-page').then((m) => ({ default: m.ContentDetailPage })),
);
const ApprovalsPage = lazy(() =>
  import('@/features/approvals/approvals-page').then((m) => ({ default: m.ApprovalsPage })),
);
const FeedPreviewPage = lazy(() =>
  import('@/features/dashboard/feed-preview-page').then((m) => ({ default: m.FeedPreviewPage })),
);
const LibraryPage = lazy(() =>
  import('@/features/media/library-page').then((m) => ({ default: m.LibraryPage })),
);
const TeamPage = lazy(() =>
  import('@/features/team/team-page').then((m) => ({ default: m.TeamPage })),
);
const BillingPage = lazy(() =>
  import('@/features/settings/billing-page').then((m) => ({ default: m.BillingPage })),
);
const SettingsPage = lazy(() =>
  import('@/features/settings/settings-page').then((m) => ({ default: m.SettingsPage })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function PageLoader() {
  return (
    <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 text-xs text-muted-foreground">
      <Wordmark size="sm" />
      <span>Carregando...</span>
    </div>
  );
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { session, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background text-xs text-muted-foreground">
        <Wordmark size="md" />
        <span>Carregando sessão...</span>
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

function RequireOrganization({ children }: { children: ReactNode }) {
  const { organizations, isLoading } = useAuth();
  const { activeOrganization } = useOrganization();

  if (isLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background text-xs text-muted-foreground">
        <Wordmark size="md" />
        <span>Carregando organização...</span>
      </div>
    );
  }

  if (organizations.length === 0 || !activeOrganization) {
    return <Navigate to="/onboarding" replace />;
  }

  return <>{children}</>;
}

export function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <OrganizationProvider>
            <BrowserRouter>
              <Suspense fallback={<PageLoader />}>
                <Routes>
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                  <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                  <Route path="/invite/:token" element={<AcceptInvitePage />} />
                  <Route path="/p/:token" element={<PortalPage />} />
                  <Route path="/privacy" element={<PrivacyPage />} />
                  <Route path="/data-deletion" element={<DataDeletionPage />} />

                  <Route
                    path="/onboarding"
                    element={
                      <RequireAuth>
                        <OnboardingPage />
                      </RequireAuth>
                    }
                  />

                  <Route
                    path="/app/*"
                    element={
                      <RequireAuth>
                        <RequireOrganization>
                          <AppShell>
                            <Suspense fallback={<PageLoader />}>
                              <Routes>
                                <Route path="dashboard" element={<DashboardPage />} />
                                <Route path="clients" element={<ClientsPage />} />
                                <Route path="clients/:clientId" element={<ClientDetailPage />} />
                                <Route path="calendar" element={<CalendarPage />} />
                                <Route path="contents/:contentId" element={<ContentDetailPage />} />
                                <Route path="approvals" element={<ApprovalsPage />} />
                                <Route path="feed-preview" element={<FeedPreviewPage />} />
                                <Route path="library" element={<LibraryPage />} />
                                <Route path="team" element={<TeamPage />} />
                                <Route path="billing" element={<BillingPage />} />
                                <Route path="settings" element={<SettingsPage />} />
                                <Route path="*" element={<Navigate to="/app/dashboard" replace />} />
                              </Routes>
                            </Suspense>
                          </AppShell>
                        </RequireOrganization>
                      </RequireAuth>
                    }
                  />

                  <Route path="*" element={<Navigate to="/login" replace />} />
                </Routes>
              </Suspense>
            </BrowserRouter>
          </OrganizationProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
