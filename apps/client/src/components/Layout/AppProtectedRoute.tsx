import { Navigate, useParams } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { useApps } from "../../hooks/useApps";
import { AIWorkspaceSkeleton } from "../AIWorkspaceSkeleton";

export function AppProtectedRoute({ children }: { children: React.ReactNode }) {
    const { slug } = useParams<{ slug: string }>();
    const { user, isLoading: isAuthLoading } = useAuth();
    const { data: apps, isLoading: isAppsLoading } = useApps();

    const needsPreviewCatalogCheck = !user && Boolean(slug);

    if (isAuthLoading || (needsPreviewCatalogCheck && isAppsLoading)) {
        if (!slug) {
            return <AIWorkspaceSkeleton />;
        }
        return <div className="min-h-screen bg-black" />;
    }

    // If not logged in:
    if (!user) {
        // If route has an app slug, allow access only to the first 4 preview apps (fail closed if catalog fails)
        if (slug) {
            if (!apps || apps.length === 0) {
                return <Navigate to="/register" replace />;
            }
            const allowedSlugs = apps.slice(0, 4).map(app => app.slug);
            if (!allowedSlugs.includes(slug)) {
                return <Navigate to="/register" replace />;
            }
        } else {
            // For general user-only routes (/workspaces, /collections, /boards/:boardId), require authentication
            return <Navigate to="/login" replace />;
        }
    }

    return <>{children}</>;
}
