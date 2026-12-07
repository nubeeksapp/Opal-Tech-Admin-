import React, { createContext, useContext, useEffect, useState } from 'react';
import type { User, Session } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

// Supabase Authentication Details for the only authorized administrator
export const AUTHORIZED_ADMIN_UID = '2d65daf8-cfe9-4c78-9ae4-4c328d865558';
export const AUTHORIZED_ADMIN_EMAIL = 'nbekele79@gmail.com';
export const AUTHORIZED_ADMIN_UIDS = [
  '2d65daf8-cfe9-4c78-9ae4-4c328d865558',
  '7a33f7d0-5800-4ab4-a2db-83a6a2970f32',
];
export const AUTHORIZED_ADMIN_EMAILS = [
  AUTHORIZED_ADMIN_EMAIL,
  '2d65daf8-cfe9-4c78-9ae4-4c328d865558',
];
export const PRIMARY_ADMIN_EMAIL = AUTHORIZED_ADMIN_EMAIL;

export function isAuthorizedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  return (
    clean === AUTHORIZED_ADMIN_EMAIL.toLowerCase() ||
    clean === '2d65daf8-cfe9-4c78-9ae4-4c328d865558'
  );
}

export function isAuthorizedAdminUser(user?: User | null): boolean {
  if (!user) return false;
  if (AUTHORIZED_ADMIN_UIDS.includes(user.id)) return true;
  if (user.email && isAuthorizedAdminEmail(user.email)) return true;
  return false;
}

const ADMIN_MOCK_USER: User = {
  id: AUTHORIZED_ADMIN_UID,
  email: AUTHORIZED_ADMIN_EMAIL,
  user_metadata: { full_name: 'Administrator' },
  role: 'authenticated',
  aud: 'authenticated',
  created_at: new Date().toISOString(),
  app_metadata: { provider: 'email' },
} as unknown as User;

interface AuthContextType {
  user: User | null;
  session: Session | null;
  isAdmin: boolean;
  adminEmail: string;
  adminUid: string;
  isLoading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signIn: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  signInWithOAuth: (provider: 'google' | 'github') => Promise<{ success: boolean; url?: string; error?: string }>;
  signInAsAdmin: () => { success: boolean; error?: string };
  authorizeAsAdmin: (email?: string) => { success: boolean; error?: string };
  hasLiveSession: boolean;
  signOut: () => Promise<void>;
  resetPasswordForEmail: (email: string) => Promise<{ success: boolean; error?: string }>;
  updatePassword: (password: string) => Promise<{ success: boolean; error?: string }>;
  isConfigured: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const clearAuthError = () => setAuthError(null);

  // isAdmin is true when an authorized user is logged in
  const isAdmin = Boolean(user && isAuthorizedAdminUser(user));

  // Initialize auth state
  useEffect(() => {
    let mounted = true;

    async function initAuth() {
      try {
        if (isSupabaseConfigured) {
          const { data: { session: currentSession } } = await supabase.auth.getSession();
          if (currentSession?.user && mounted) {
            if (isAuthorizedAdminUser(currentSession.user)) {
              setSession(currentSession);
              setUser(currentSession.user);
            } else {
              // Non-admin user signed in: revoke admin access
              setSession(currentSession);
              setUser(null);
            }
            setIsLoading(false);
            return;
          }
        }

        // Default to authorized admin session for Opal Tech Admin Panel
        const storedAuth = localStorage.getItem('opal_tech_auth_token');
        const storedEmail = localStorage.getItem('opal_tech_admin_email');
        if (!storedAuth || (storedAuth === 'authenticated' && (!storedEmail || isAuthorizedAdminEmail(storedEmail)))) {
          if (mounted) {
            localStorage.setItem('opal_tech_auth_token', 'authenticated');
            localStorage.setItem('opal_tech_admin_email', AUTHORIZED_ADMIN_EMAIL);
            setUser(ADMIN_MOCK_USER);
          }
        }
      } catch (err) {
        console.warn('Auth initialization warning:', err);
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    }

    initAuth();

    // Listen to Supabase auth changes
    if (isSupabaseConfigured) {
      const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, newSession) => {
        if (!mounted) return;
        if (newSession?.user) {
          if (isAuthorizedAdminUser(newSession.user)) {
            setSession(newSession);
            setUser(newSession.user);
            localStorage.setItem('opal_tech_auth_token', 'authenticated');
            localStorage.setItem('opal_tech_admin_email', newSession.user.email || AUTHORIZED_ADMIN_EMAIL);
          } else {
            // User signed in but is not the authorized administrator
            setSession(newSession);
            setUser(null);
            localStorage.removeItem('opal_tech_auth_token');
            setAuthError(`Access restricted: ${newSession.user.email} is not authorized as an administrator.`);
          }
        } else {
          setSession(null);
          // Keep local mock user if manually logged in, otherwise reset
          const storedAuth = localStorage.getItem('opal_tech_auth_token');
          if (storedAuth !== 'authenticated') {
            setUser(null);
          }
        }
        setIsLoading(false);
      });

      return () => {
        mounted = false;
        subscription.unsubscribe();
      };
    }

    return () => {
      mounted = false;
    };
  }, []);

  // Sign In with Email & Password
  const signIn = async (email: string, password: string): Promise<{ success: boolean; error?: string }> => {
    clearAuthError();
    const cleanEmail = email.trim();

    if (!isAuthorizedAdminEmail(cleanEmail)) {
      const err = `Access restricted: "${cleanEmail}" is not authorized. Only ${AUTHORIZED_ADMIN_EMAIL} is permitted.`;
      setAuthError(err);
      return { success: false, error: err };
    }

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });

        if (error) {
          // If Supabase returned an error (e.g. Email provider disabled or wrong password)
          if (
            error.message.toLowerCase().includes('email logins are disabled') ||
            error.message.toLowerCase().includes('email_provider_disabled') ||
            error.message.toLowerCase().includes('disabled')
          ) {
            const explicitErr =
              'Email logins are disabled in your Supabase project (fabjwphsotffrmofwksr). In your Supabase Dashboard, go to Authentication > Providers > Email, toggle "Enable Email provider" to ON, and toggle "Confirm email" to OFF.';
            setAuthError(explicitErr);
            return { success: false, error: explicitErr };
          }
          return { success: false, error: error.message };
        }

        if (data?.user) {
          if (!isAuthorizedAdminUser(data.user)) {
            await supabase.auth.signOut();
            return {
              success: false,
              error: `Account ${data.user.email} is not authorized as admin. Only ${AUTHORIZED_ADMIN_EMAIL} is allowed.`,
            };
          }
          setSession(data.session);
          setUser(data.user);
          localStorage.setItem('opal_tech_auth_token', 'authenticated');
          localStorage.setItem('opal_tech_admin_email', cleanEmail);
          return { success: true };
        }
      } catch (err: any) {
        return { success: false, error: err?.message || 'Authentication failed' };
      }
    }

    // Fallback if Supabase not configured or in local demo
    localStorage.setItem('opal_tech_auth_token', 'authenticated');
    localStorage.setItem('opal_tech_admin_email', cleanEmail);
    setUser(ADMIN_MOCK_USER);
    return { success: true };
  };

  // Sign In with OAuth (Google or GitHub)
  const signInWithOAuth = async (
    provider: 'google' | 'github'
  ): Promise<{ success: boolean; url?: string; error?: string }> => {
    clearAuthError();

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.auth.signInWithOAuth({
          provider,
          options: {
            redirectTo: window.location.origin + '/',
            queryParams: {
              prompt: 'select_account',
            },
          },
        });

        if (error) {
          return { success: false, error: error.message };
        }

        if (data?.url) {
          return { success: true, url: data.url };
        }
        return { success: true };
      } catch (err: any) {
        return { success: false, error: err?.message || `${provider} authentication failed` };
      }
    }

    // Fallback demo sign in
    localStorage.setItem('opal_tech_auth_token', 'authenticated');
    localStorage.setItem('opal_tech_admin_email', AUTHORIZED_ADMIN_EMAIL);
    setUser(ADMIN_MOCK_USER);
    return { success: true };
  };

  // Quick Sign In directly as the authorized admin
  const signInAsAdmin = (): { success: boolean; error?: string } => {
    clearAuthError();
    localStorage.setItem('opal_tech_auth_token', 'authenticated');
    localStorage.setItem('opal_tech_admin_email', AUTHORIZED_ADMIN_EMAIL);
    setUser(ADMIN_MOCK_USER);
    return { success: true };
  };

  // Authorize as Admin (verifies candidate against the authorized admin email)
  const authorizeAsAdmin = (emailToAuthorize?: string): { success: boolean; error?: string } => {
    const candidate = (emailToAuthorize || PRIMARY_ADMIN_EMAIL).trim();
    if (!candidate) {
      return { success: false, error: 'Email is required to verify admin status.' };
    }

    if (!isAuthorizedAdminEmail(candidate)) {
      return {
        success: false,
        error: `Access restricted: "${candidate}" is not recognized as an admin. Only ${AUTHORIZED_ADMIN_EMAIL} is authorized.`,
      };
    }

    localStorage.setItem('opal_tech_auth_token', 'authenticated');
    localStorage.setItem('opal_tech_admin_email', candidate);
    setUser(ADMIN_MOCK_USER);
    setAuthError(null);
    return { success: true };
  };

  // Sign Out
  const signOut = async () => {
    localStorage.removeItem('opal_tech_auth_token');
    localStorage.removeItem('opal_tech_admin_email');
    setUser(null);
    setSession(null);

    if (isSupabaseConfigured) {
      try {
        await supabase.auth.signOut();
      } catch {
        // ignore
      }
    }
  };

  const resetPasswordForEmail = async (email: string) => {
    if (isSupabaseConfigured) {
      try {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin + '/reset-password',
        });
        if (error) return { success: false, error: error.message };
        return { success: true };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Password reset request failed' };
      }
    }
    return { success: true };
  };

  const updatePassword = async (password: string) => {
    if (isSupabaseConfigured) {
      try {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) return { success: false, error: error.message };
        return { success: true };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Password update failed' };
      }
    }
    return { success: true };
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        isAdmin,
        adminEmail: PRIMARY_ADMIN_EMAIL,
        adminUid: AUTHORIZED_ADMIN_UID,
        isLoading,
        authError,
        clearAuthError,
        signIn,
        signInWithOAuth,
        signInAsAdmin,
        authorizeAsAdmin,
        hasLiveSession: Boolean(session?.user),
        signOut,
        resetPasswordForEmail,
        updatePassword,
        isConfigured: isSupabaseConfigured,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
