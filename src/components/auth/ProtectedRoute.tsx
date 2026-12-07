import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Skeleton } from '../ui/Skeleton';
import { LogoTile } from '../ui/LogoTile';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

/**
 * ProtectedRoute requires authentication to access the admin portal.
 * Unauthenticated users are redirected to /login with return target state.
 */
export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children }) => {
  const { user, isAdmin, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#0A0E1A] flex flex-col items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <LogoTile size="lg" />
          <div className="text-white text-sm font-semibold tracking-wide">
            Verifying Admin Authentication...
          </div>
          <div className="w-48 mt-2 space-y-2">
            <Skeleton className="h-2 w-full" />
            <Skeleton className="h-2 w-3/4 mx-auto" />
          </div>
        </div>
      </div>
    );
  }

  // If user is not authenticated or not logged in as the authorized admin, redirect to /login
  if (!user || !isAdmin) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};
