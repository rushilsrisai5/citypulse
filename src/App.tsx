import { Activity } from 'lucide-react';
import { lazy, Suspense, useEffect } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { CommandCenterLayout } from './components/layout/CommandCenterLayout';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import {
  ADMIN_ROLES,
  CITIZEN_ROLES,
  FIELD_STAFF_ROLES,
  NAVIGATION_ITEMS,
  OFFICER_ROLES,
} from './data/navigation';
import { AuthProvider } from './features/authentication/AuthContext';
import { AccessDeniedPage } from './features/authentication/AccessDeniedPage';
import { ProtectedRoute, PublicOnlyRoute } from './features/authentication/ProtectedRoute';
import { RoleProtectedRoute } from './features/authentication/RoleProtectedRoute';

const LoginPage = lazy(() =>
  import('./features/authentication/LoginPage').then((m) => ({
    default: m.LoginPage,
  })),
);
const RegisterPage = lazy(() =>
  import('./features/authentication/RegisterPage').then((m) => ({
    default: m.RegisterPage,
  })),
);
const CityOverviewPage = lazy(() =>
  import('./pages/CityOverviewPage').then((m) => ({
    default: m.CityOverviewPage,
  })),
);
const DigitalTwinPage = lazy(() =>
  import('./pages/DigitalTwinPage').then((m) => ({
    default: m.DigitalTwinPage,
  })),
);
const TrafficMobilityPage = lazy(() =>
  import('./pages/TrafficMobilityPage').then((m) => ({
    default: m.TrafficMobilityPage,
  })),
);
const EnvironmentPage = lazy(() =>
  import('./pages/EnvironmentPage').then((m) => ({
    default: m.EnvironmentPage,
  })),
);
const WaterManagementPage = lazy(() =>
  import('./pages/WaterManagementPage').then((m) => ({
    default: m.WaterManagementPage,
  })),
);
const WasteManagementPage = lazy(() =>
  import('./pages/WasteManagementPage').then((m) => ({
    default: m.WasteManagementPage,
  })),
);
const EmergencyResponsePage = lazy(() =>
  import('./pages/EmergencyResponsePage').then((m) => ({
    default: m.EmergencyResponsePage,
  })),
);
const IncidentsComplaintsPage = lazy(() =>
  import('./pages/IncidentsComplaintsPage').then((m) => ({
    default: m.IncidentsComplaintsPage,
  })),
);
const SubmitComplaintPage = lazy(() =>
  import('./features/complaints/SubmitComplaintPage').then((m) => ({
    default: m.SubmitComplaintPage,
  })),
);
const MyComplaintsPage = lazy(() =>
  import('./features/complaints/MyComplaintsPage').then((m) => ({
    default: m.MyComplaintsPage,
  })),
);
const FieldOperationsPage = lazy(() =>
  import('./pages/FieldOperationsPage').then((m) => ({
    default: m.FieldOperationsPage,
  })),
);
const AiIntelligencePage = lazy(() =>
  import('./pages/AiIntelligencePage').then((m) => ({
    default: m.AiIntelligencePage,
  })),
);
const ReportsAnalyticsPage = lazy(() =>
  import('./pages/ReportsAnalyticsPage').then((m) => ({
    default: m.ReportsAnalyticsPage,
  })),
);
const SlaEscalationPage = lazy(() =>
  import('./pages/SlaEscalationPage').then((m) => ({
    default: m.SlaEscalationPage,
  })),
);
const AdministrationPage = lazy(() =>
  import('./pages/AdministrationPage').then((m) => ({
    default: m.AdministrationPage,
  })),
);

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[260px] items-center justify-center p-6"
    >
      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5 shadow-xs">
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
          <Activity className="h-4 w-4 animate-pulse" aria-hidden="true" />
        </span>
        <div>
          <p className="text-xs font-semibold text-slate-900">
            Loading CityPulse Module
          </p>
          <p className="text-[11px] text-slate-500">
            Preparing telemetry view...
          </p>
        </div>
      </div>
    </div>
  );
}

function RouteTitleSync() {
  const { pathname } = useLocation();

  useEffect(() => {
    if (pathname === '/login') {
      document.title = 'Sign In | CityPulse Smart City Digital Twin';
      return;
    }
    if (pathname === '/register') {
      document.title = 'Citizen Registration | CityPulse Smart City Digital Twin';
      return;
    }
    if (pathname === '/access-denied') {
      document.title = 'Access Denied | CityPulse Smart City Digital Twin';
      return;
    }

    const matched = NAVIGATION_ITEMS.find((item) => item.path === pathname);
    document.title = matched
      ? `${matched.label} | CityPulse Smart City Digital Twin`
      : 'CityPulse | Smart City Digital Twin';
  }, [pathname]);

  return null;
}

function RoutedContent() {
  const { pathname } = useLocation();
  const navigate = useNavigate();

  return (
    <ErrorBoundary
      resetKey={pathname}
      onReturnHome={
        pathname !== '/' ? () => navigate('/', { replace: true }) : undefined
      }
    >
      <Suspense fallback={<RouteLoadingFallback />}>
        <Routes>
          <Route element={<PublicOnlyRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
          </Route>

          <Route element={<ProtectedRoute />}>
            <Route element={<CommandCenterLayout />}>
              <Route index element={<CityOverviewPage />} />
              <Route path="/digital-twin" element={<DigitalTwinPage />} />
              <Route path="/traffic" element={<TrafficMobilityPage />} />
              <Route path="/environment" element={<EnvironmentPage />} />
              <Route path="/water" element={<WaterManagementPage />} />
              <Route path="/waste" element={<WasteManagementPage />} />
              <Route path="/emergency" element={<EmergencyResponsePage />} />
              <Route path="/incidents" element={<IncidentsComplaintsPage />} />
              <Route
                path="/complaints/new"
                element={
                  <RoleProtectedRoute allowedRoles={CITIZEN_ROLES}>
                    <SubmitComplaintPage />
                  </RoleProtectedRoute>
                }
              />
              <Route
                path="/my-complaints"
                element={
                  <RoleProtectedRoute allowedRoles={CITIZEN_ROLES}>
                    <MyComplaintsPage />
                  </RoleProtectedRoute>
                }
              />

              <Route
                path="/field-operations"
                element={
                  <RoleProtectedRoute allowedRoles={FIELD_STAFF_ROLES}>
                    <FieldOperationsPage />
                  </RoleProtectedRoute>
                }
              />

              <Route
                path="/ai-intelligence"
                element={
                  <RoleProtectedRoute allowedRoles={OFFICER_ROLES}>
                    <AiIntelligencePage />
                  </RoleProtectedRoute>
                }
              />

              <Route
                path="/reports"
                element={
                  <RoleProtectedRoute allowedRoles={OFFICER_ROLES}>
                    <ReportsAnalyticsPage />
                  </RoleProtectedRoute>
                }
              />

              <Route
                path="/sla-monitoring"
                element={
                  <RoleProtectedRoute allowedRoles={OFFICER_ROLES}>
                    <SlaEscalationPage />
                  </RoleProtectedRoute>
                }
              />

              <Route
                path="/admin"
                element={
                  <RoleProtectedRoute allowedRoles={ADMIN_ROLES}>
                    <AdministrationPage />
                  </RoleProtectedRoute>
                }
              />

              <Route path="/access-denied" element={<AccessDeniedPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Route>
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <RouteTitleSync />
        <RoutedContent />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
