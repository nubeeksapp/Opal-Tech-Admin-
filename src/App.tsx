import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { PostsProvider } from './context/PostsContext';
import { ToastProvider } from './context/ToastContext';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { AppShell } from './components/layout/AppShell';
import { LoginPage } from './pages/LoginPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { DashboardPage } from './pages/DashboardPage';
import { ManageAppsPage } from './pages/ManageAppsPage';
import { AddAppPage } from './pages/AddAppPage';
import { EditAppPage } from './pages/EditAppPage';
import { MigratePage } from './pages/MigratePage';
import { NotFoundPage } from './pages/NotFoundPage';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <PostsProvider>
            <Routes>
              {/* Authentication routes */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />

              {/* Protected routes wrapped in AppShell */}
              <Route
                path="/"
                element={
                  <ProtectedRoute>
                    <AppShell>
                      <DashboardPage />
                    </AppShell>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/apps"
                element={
                  <ProtectedRoute>
                    <AppShell>
                      <ManageAppsPage />
                    </AppShell>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/apps/new"
                element={
                  <ProtectedRoute>
                    <AppShell>
                      <AddAppPage />
                    </AppShell>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/apps/:id/edit"
                element={
                  <ProtectedRoute>
                    <AppShell>
                      <EditAppPage />
                    </AppShell>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/migrate"
                element={
                  <ProtectedRoute>
                    <AppShell>
                      <MigratePage />
                    </AppShell>
                  </ProtectedRoute>
                }
              />

              {/* 404 Not Found */}
              <Route
                path="*"
                element={
                  <ProtectedRoute>
                    <AppShell>
                      <NotFoundPage />
                    </AppShell>
                  </ProtectedRoute>
                }
              />
            </Routes>
          </PostsProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
