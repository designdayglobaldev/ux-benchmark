import { useState, useMemo, lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Outlet, Navigate, Link } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Navbar } from "./components/Layout/Navbar";
import { InspectContext } from "./contexts/InspectContext";
import { AuthProvider } from "./contexts/AuthContext";
import { UpgradeProvider } from "./contexts/UpgradeContext";
import { OnboardingProvider } from "./contexts/OnboardingContext";
import { AppProtectedRoute } from "./components/Layout/AppProtectedRoute";
import { UpgradeModal } from "./components/Pricing/UpgradeModal";
import { useFeatureFlag } from "./hooks/useFeatureFlag";
import { FeaturePlaceholder } from "./components/FeaturePlaceholder";
import { StudioPageSkeleton } from "./components/StudioPageSkeleton";

// Lazy-load all page routes so heavy dependencies (Sandpack, Socket.IO, etc.) only load when visited
const AIWorkspace = lazy(() => import("./Pages/AIWorkspace").then((m) => ({ default: m.AIWorkspace })));
const Dashboard = lazy(() => import("./Pages/Dashboard").then((m) => ({ default: m.Dashboard })));
const Browse = lazy(() => import("./Pages/Browse").then((m) => ({ default: m.Browse })));
const Benchmark = lazy(() => import("./Pages/Benchmark").then((m) => ({ default: m.Benchmark })));
const Flows = lazy(() => import("./Pages/Flows").then((m) => ({ default: m.Flows })));
const FlowDetail = lazy(() => import("./Pages/FlowDetail").then((m) => ({ default: m.FlowDetail })));
const AppPage = lazy(() => import("./Pages/AppPage").then((m) => ({ default: m.AppPage })));
const AppFlows = lazy(() => import("./Pages/AppFlows").then((m) => ({ default: m.AppFlows })));
const AppScreens = lazy(() => import("./Pages/AppScreens").then((m) => ({ default: m.AppScreens })));
const AppAllScreens = lazy(() => import("./Pages/AppAllScreens").then((m) => ({ default: m.AppAllScreens })));
const Workspaces = lazy(() => import("./Pages/Workspaces").then((m) => ({ default: m.Workspaces })));
const SharedBoard = lazy(() => import("./Pages/SharedBoard").then((m) => ({ default: m.SharedBoard })));
const Pricing = lazy(() => import("./Pages/Pricing").then((m) => ({ default: m.Pricing })));
const Login = lazy(() => import("./Pages/Login").then((m) => ({ default: m.Login })));
const Register = lazy(() => import("./Pages/Register").then((m) => ({ default: m.Register })));
const DesignStudio = lazy(() => import("./Pages/DesignStudio").then((m) => ({ default: m.DesignStudio })));
const LazyDesignAgentStudio = lazy(() =>
  import("./Pages/DesignAgentStudio").then((m) => ({ default: m.DesignAgentStudio }))
);

function RouteFallback() {
  return (
    <div className="flex-1 min-h-[60vh] flex items-center justify-center bg-black text-neutral-400 text-sm">
      Loading...
    </div>
  );
}

function NotFoundPage() {
  return (
    <div className="flex-1 min-h-[70vh] flex flex-col items-center justify-center gap-4 bg-black text-white px-6 text-center">
      <h1 className="text-4xl font-semibold tracking-tight">404</h1>
      <p className="text-neutral-400 max-w-md">The page you are looking for does not exist or has been moved.</p>
      <Link to="/" className="px-4 py-2 rounded-full bg-white text-black text-sm font-medium hover:bg-neutral-200 transition-colors">
        Back to Home
      </Link>
    </div>
  );
}

function FeatureGuard({ 
  flagKey, 
  title, 
  defaultEnabled = false,
  children 
}: { 
  flagKey: string; 
  title?: string; 
  defaultEnabled?: boolean;
  children: React.ReactNode 
}) {
  const flag = useFeatureFlag(flagKey, defaultEnabled);

  // If status is not yet confirmed, render clean skeleton — NEVER leak real UI
  if (!flag.isLoaded) {
    return <StudioPageSkeleton />;
  }

  // If feature is active, render normal page
  if (flag.enabled) {
    return <>{children}</>;
  }

  // If feature is disabled and configured to hide:
  if (flag.behavior === 'hide') {
    return <Navigate to="/" replace />;
  }

  // Otherwise, render placeholder (Coming Soon or Maintenance)
  return (
    <FeaturePlaceholder
      title={title || 'Feature'}
      behavior={flag.behavior}
      customMessage={flag.customMessage}
    />
  );
}

function MainLayout() {
  return (
    <div className="min-h-screen bg-black text-white relative font-sans flex flex-col">
      <Navbar />
      <Outlet />
      <UpgradeModal />
    </div>
  );
}

function AuthLayout() {
  return (
    <div className="min-h-screen bg-black text-white relative font-sans flex flex-col">
      <Outlet />
    </div>
  );
}

function App() {
  const [isInspectMode, setIsInspectMode] = useState(false);
  const inspectValue = useMemo(() => ({ isInspectMode, setIsInspectMode }), [isInspectMode]);

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <UpgradeProvider>
            <OnboardingProvider>
              <InspectContext.Provider value={inspectValue}>
                <BrowserRouter>
                  <Suspense fallback={<RouteFallback />}>
                    <Routes>
            {/* Routes with Navbar */}
            <Route element={<MainLayout />}>
              {/* AI Workspace is primary Home (/) & dedicated clean /aiworkspace/c/:id */}
              <Route path="/" element={<AppProtectedRoute><AIWorkspace /></AppProtectedRoute>} />
              <Route path="/aiworkspace" element={<AppProtectedRoute><AIWorkspace /></AppProtectedRoute>} />
              <Route path="/aiworkspace/c/:id" element={<AppProtectedRoute><AIWorkspace /></AppProtectedRoute>} />
              <Route path="/workspace/c/:id" element={<AppProtectedRoute><AIWorkspace /></AppProtectedRoute>} />
              <Route path="/ai-workspace" element={<AppProtectedRoute><AIWorkspace /></AppProtectedRoute>} />
              
              {/* Apps Catalog */}
              <Route path="/apps" element={<Dashboard />} />
              <Route path="/dashboard" element={<Navigate to="/apps" replace />} />
              <Route path="/browse" element={<Browse />} />

              <Route 
                path="/benchmark" 
                element={
                  <FeatureGuard flagKey="ai-benchmark" title="AI Benchmark" defaultEnabled={true}>
                    <Benchmark />
                  </FeatureGuard>
                } 
              />
              <Route path="/flows" element={<Flows />} />
              <Route path="/flows/:slug" element={<FlowDetail />} />
              <Route path="/pricing" element={<Pricing />} />
              <Route 
                path="/design-agent" 
                element={
                  <FeatureGuard flagKey="design-agent-studio" title="Design Agent Studio">
                    <Suspense fallback={<StudioPageSkeleton />}>
                      <LazyDesignAgentStudio />
                    </Suspense>
                  </FeatureGuard>
                } 
              />
              <Route path="/app/:slug" element={<AppProtectedRoute><AppPage /></AppProtectedRoute>} />
              <Route path="/app/:slug/flows" element={<AppProtectedRoute><AppFlows /></AppProtectedRoute>} />
              <Route path="/app/:slug/screens" element={<AppProtectedRoute><AppScreens /></AppProtectedRoute>} />
              <Route path="/app/:slug/all-screens" element={<AppProtectedRoute><AppAllScreens /></AppProtectedRoute>} />
              <Route path="/app/:slug/screens/:screenSlug" element={<AppProtectedRoute><AppScreens /></AppProtectedRoute>} />
              <Route path="/workspaces" element={<AppProtectedRoute><Workspaces /></AppProtectedRoute>} />
              <Route path="/collections" element={<AppProtectedRoute><Workspaces /></AppProtectedRoute>} />
              <Route path="/boards/:boardId" element={<AppProtectedRoute><SharedBoard /></AppProtectedRoute>} />
            </Route>

            {/* Routes without Navbar */}
            <Route element={<AuthLayout />}>
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/studio" element={<DesignStudio />} />
            </Route>
            <Route path="*" element={<MainLayout />}>
              <Route path="*" element={<NotFoundPage />} />
            </Route>
                    </Routes>
                  </Suspense>
                </BrowserRouter>
              </InspectContext.Provider>
            </OnboardingProvider>
          </UpgradeProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  )
}

export default App
