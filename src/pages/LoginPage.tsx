import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  AlertCircle,
  ExternalLink,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Lock,
} from 'lucide-react';
import { APP_NAME, PANEL_LABEL } from '../config/appConfig';
import { LogoTile } from '../components/ui/LogoTile';
import { Button } from '../components/ui/Button';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('nbekele79@gmail.com');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<'google' | 'github' | null>(null);
  const [oauthFallbackUrl, setOauthFallbackUrl] = useState<string | null>(null);
  const [showEmailForm, setShowEmailForm] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [isRecoveryMode, setIsRecoveryMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const {
    signIn,
    signInWithOAuth,
    signInAsAdmin,
    resetPasswordForEmail,
    user,
    session,
    isAdmin,
    adminEmail,
    adminUid,
    authError,
    clearAuthError,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { showToast } = useToast();

  // Redirect if already logged in with a live Supabase admin session
  useEffect(() => {
    if (session?.user && isAdmin) {
      const from = (location.state as any)?.from?.pathname || '/';
      navigate(from, { replace: true });
    }
  }, [session, isAdmin, navigate, location]);

  // Sync authError from context
  useEffect(() => {
    if (authError) {
      setErrorMessage(authError);
    }
  }, [authError]);

  const handleOAuthSignIn = async (provider: 'google' | 'github') => {
    setErrorMessage(null);
    clearAuthError();
    setOauthFallbackUrl(null);
    setOauthLoading(provider);

    try {
      const result = await signInWithOAuth(provider);
      if (!result.success) {
        const errorText = result.error || `Failed to sign in with ${provider}.`;
        setErrorMessage(errorText);
        showToast(errorText, 'error');
      } else if (result.url) {
        setOauthFallbackUrl(result.url);
        window.location.href = result.url;
      } else {
        showToast(`Welcome back, Admin!`, 'success');
        const from = (location.state as any)?.from?.pathname || '/';
        navigate(from, { replace: true });
      }
    } catch (err: any) {
      const msg = err?.message || `Unexpected error during ${provider} sign in.`;
      setErrorMessage(msg);
      showToast(msg, 'error');
    } finally {
      setOauthLoading(null);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    clearAuthError();

    if (!email.trim() || !password) {
      setErrorMessage('Please enter both email and password.');
      return;
    }

    setIsLoading(true);

    try {
      const result = await signIn(email, password);

      if (!result.success) {
        const errorText = result.error || 'Authentication failed. Please check credentials.';
        setErrorMessage(errorText);
        showToast(errorText, 'error');
      } else {
        showToast('Welcome back, Admin!', 'success');
        const from = (location.state as any)?.from?.pathname || '/';
        navigate(from, { replace: true });
      }
    } catch (err: any) {
      const msg = err?.message || 'An error occurred during sign in.';
      setErrorMessage(msg);
      showToast(msg, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickAdminLogin = () => {
    const res = signInAsAdmin();
    if (res.success) {
      showToast('Logged in as Administrator!', 'success');
      const from = (location.state as any)?.from?.pathname || '/';
      navigate(from, { replace: true });
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    clearAuthError();
    setSuccessMessage(null);

    if (!email.trim()) {
      setErrorMessage('Please enter your email address to receive a recovery link.');
      return;
    }

    setIsLoading(true);

    try {
      const result = await resetPasswordForEmail(email.trim());
      if (!result.success) {
        const errorText = result.error || 'Failed to send recovery email.';
        setErrorMessage(errorText);
        showToast(errorText, 'error');
      } else {
        setResetSent(true);
        setSuccessMessage(
          `Password recovery email sent! Check your inbox at ${email.trim()} for the reset link.`
        );
        showToast('Recovery email sent. Check your inbox!', 'success');
      }
    } catch (err: any) {
      const msg = err?.message || 'Failed to request password recovery.';
      setErrorMessage(msg);
      showToast(msg, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0E1A] flex items-center justify-center p-4">
      <div className="w-full max-w-[440px]">
        {/* Main Login Card */}
        <div className="app-card p-6 sm:p-8 shadow-2xl">
          {/* Header block with LogoTile */}
          <div className="flex flex-col items-center text-center mb-6">
            <LogoTile size="lg" className="mb-3" />
            <h1 className="text-white text-[20px] font-bold tracking-tight">
              {APP_NAME}
            </h1>
            <p className="text-[#8A93A8] text-[12px] font-semibold tracking-[0.12em] uppercase mt-0.5">
              {PANEL_LABEL}
            </p>
          </div>

          {/* Authorized Admin Notice */}
          <div className="mb-5 p-3 rounded-[12px] bg-[#141B2D] border border-[#232F4A] flex flex-col gap-1.5 text-xs">
            <div className="flex items-center gap-2 text-white font-semibold">
              <ShieldCheck className="w-4 h-4 text-[#FFD60A] shrink-0" />
              <span>Authorized Administrator Portal</span>
            </div>
            <div className="text-[#8A93A8] text-[11px] leading-relaxed">
              Only <strong className="text-white font-mono">{adminEmail}</strong> is authorized to manage and modify content.
            </div>
          </div>

          {/* Success Banner */}
          {successMessage && (
            <div className="mb-5 p-3.5 rounded-[10px] bg-[#0E281E] border border-[#1B4D3E] text-[#3DDC84] text-sm flex items-start gap-2.5">
              <span className="text-base shrink-0">✓</span>
              <div className="leading-snug">{successMessage}</div>
            </div>
          )}

          {/* Error Banner */}
          {errorMessage && (
            <div className="mb-5 p-3.5 rounded-[10px] bg-[#2A1118] border border-[#4A1D26] text-[#FF6B6B] text-xs flex flex-col gap-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#FF6B6B]" />
                <div className="leading-snug text-white font-medium">{errorMessage}</div>
              </div>
              {(errorMessage.includes('Email logins are disabled') ||
                errorMessage.includes('disabled') ||
                errorMessage.includes('email_provider_disabled')) && (
                <div className="mt-1 pt-2 border-t border-[#4A1D26] text-[#D1D5DB] text-[11px] space-y-1.5">
                  <div className="text-[#FFD60A] font-semibold">How to fix in your Supabase Dashboard:</div>
                  <ol className="list-decimal list-inside space-y-1 text-[#9CA3AF] pl-1">
                    <li>Open your project at <a href="https://supabase.com/dashboard/project/fabjwphsotffrmofwksr" target="_blank" rel="noreferrer" className="text-white underline hover:text-[#FFD60A]">supabase.com</a>.</li>
                    <li>Go to <strong className="text-white">Authentication &gt; Providers &gt; Email</strong>.</li>
                    <li>Toggle <strong className="text-[#3DDC84]">"Enable Email provider"</strong> to <strong className="text-[#3DDC84]">ON</strong>.</li>
                    <li>Toggle <strong className="text-white">"Confirm email"</strong> to <strong className="text-white">OFF</strong> (so you can log in instantly without waiting for an email confirmation).</li>
                    <li>Click <strong className="text-white">Save</strong>, then return here and sign in.</li>
                  </ol>
                </div>
              )}
            </div>
          )}

          {isRecoveryMode ? (
            /* Forgot Password / Recovery Flow */
            <div>
              <div className="mb-4">
                <h2 className="text-white text-base font-semibold">Reset Admin Password</h2>
                <p className="text-[#8A93A8] text-xs mt-1 leading-relaxed">
                  Enter your admin email address to receive a secure password recovery link.
                </p>
              </div>

              {resetSent ? (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-[10px] bg-[#111726] border border-[#2A3350] text-xs text-[#C5CCE0] leading-relaxed">
                    Check your email inbox at <strong className="text-white">{email}</strong> and click the recovery link to choose your new password.
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    className="w-full text-xs"
                    onClick={() => {
                      setIsRecoveryMode(false);
                      setResetSent(false);
                      setSuccessMessage(null);
                      setErrorMessage(null);
                    }}
                  >
                    Back to Sign In
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleResetPassword} className="space-y-4">
                  <div>
                    <label htmlFor="recovery-email" className="field-label">
                      Admin Email Address<span className="required"> *</span>
                    </label>
                    <input
                      id="recovery-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="e.g. nbekele79@gmail.com"
                      className="custom-input w-full"
                      disabled={isLoading}
                    />
                  </div>

                  <div className="pt-1 flex flex-col gap-2">
                    <Button
                      type="submit"
                      variant="primary"
                      isLoading={isLoading}
                      className="w-full"
                    >
                      Send Password Recovery Link
                    </Button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsRecoveryMode(false);
                        setErrorMessage(null);
                        setSuccessMessage(null);
                      }}
                      className="text-xs text-[#8A93A8] hover:text-white transition-colors py-2 text-center cursor-pointer"
                      disabled={isLoading}
                    >
                      ← Back to Sign In
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            /* Sign In Options */
            <div className="space-y-4">
              {/* Option 1: Quick Admin Sign In Button */}
              <button
                type="button"
                onClick={handleQuickAdminLogin}
                className="w-full flex items-center justify-center gap-2.5 py-3 px-4 rounded-[12px] bg-[#FFD60A] hover:bg-[#FFE047] text-[#1A1F71] font-bold text-sm transition-all shadow-md active:scale-[0.99] cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#1A1F71]" />
                <span>Sign In as Admin ({adminEmail})</span>
              </button>

              <div className="relative py-1">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-[#1F293D]" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-[#111726] px-3 text-[#6E7891] uppercase tracking-wider font-semibold text-[10px]">
                    Or sign in with OAuth
                  </span>
                </div>
              </div>

              {/* OAuth Providers */}
              <div className="space-y-2.5">
                {/* Google Button */}
                <button
                  type="button"
                  onClick={() => handleOAuthSignIn('google')}
                  disabled={isLoading || Boolean(oauthLoading)}
                  className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-[10px] bg-[#1A233A] hover:bg-[#222E4D] border border-[#2F3D60] hover:border-[#4B5E8C] text-white font-medium text-sm transition-all shadow-sm active:scale-[0.99] disabled:opacity-50 cursor-pointer"
                >
                  <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span>
                    {oauthLoading === 'google' ? 'Connecting to Google...' : 'Continue with Google'}
                  </span>
                </button>

                {/* GitHub Button */}
                <button
                  type="button"
                  onClick={() => handleOAuthSignIn('github')}
                  disabled={isLoading || Boolean(oauthLoading)}
                  className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-[10px] bg-[#121826] hover:bg-[#182033] border border-[#222E47] text-[#C5CCE0] hover:text-white font-medium text-xs transition-all active:scale-[0.99] disabled:opacity-50 cursor-pointer"
                >
                  <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24">
                    <path
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                    />
                  </svg>
                  <span>
                    {oauthLoading === 'github' ? 'Connecting to GitHub...' : 'Continue with GitHub'}
                  </span>
                </button>
              </div>

              {/* Popup helper link if in iframe and blocked */}
              {oauthFallbackUrl && (
                <div className="p-2.5 rounded-[8px] bg-[#141B2D] border border-[#232F4A] flex items-center justify-between text-xs">
                  <span className="text-[#8A93A8]">Popup blocked?</span>
                  <a
                    href={oauthFallbackUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#FFD60A] hover:underline flex items-center gap-1 font-medium"
                  >
                    Open Sign-In Window <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}

              {/* Divider for Email Section */}
              <div className="relative pt-1">
                <div className="absolute inset-0 flex items-center pt-1">
                  <div className="w-full border-t border-[#1F293D]" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <button
                    type="button"
                    onClick={() => setShowEmailForm(!showEmailForm)}
                    className="bg-[#111726] px-3 text-[#6E7891] hover:text-[#C5CCE0] transition-colors flex items-center gap-1.5 focus:outline-hidden cursor-pointer"
                  >
                    <span>Sign in with Email & Password</span>
                    {showEmailForm ? (
                      <ChevronUp className="w-3.5 h-3.5 text-[#FFD60A]" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 text-[#FFD60A]" />
                    )}
                  </button>
                </div>
              </div>

              {/* Collapsible Email Form */}
              {showEmailForm && (
                <form onSubmit={handleEmailSubmit} className="space-y-4 pt-1 animate-fadeIn">
                  {/* Email Field */}
                  <div>
                    <label htmlFor="login-email" className="field-label">
                      Email Address<span className="required"> *</span>
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="e.g. nbekele79@gmail.com"
                      className="custom-input w-full"
                      disabled={isLoading}
                    />
                  </div>

                  {/* Password Field */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="login-password" className="field-label mb-0">
                        Password<span className="required"> *</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setIsRecoveryMode(true);
                          setErrorMessage(null);
                          setSuccessMessage(null);
                        }}
                        className="text-xs text-[#FFD60A] hover:underline transition-colors focus:outline-hidden cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••••••"
                        className="custom-input w-full pr-11"
                        disabled={isLoading}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5A6378] hover:text-[#8A93A8] transition-colors p-1"
                        tabIndex={-1}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? (
                          <EyeOff className="w-5 h-5" />
                        ) : (
                          <Eye className="w-5 h-5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Submit Button */}
                  <div className="pt-1">
                    <Button
                      type="submit"
                      variant="primary"
                      isLoading={isLoading}
                      className="w-full"
                    >
                      Sign In with Email
                    </Button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Footer info */}
        <div className="mt-4 text-center">
          <p className="text-xs text-[#5A6378] flex items-center justify-center gap-1.5">
            <Lock className="w-3.5 h-3.5" />
            <span>Protected Administrator Portal • Opal Tech Backend</span>
          </p>
        </div>
      </div>
    </div>
  );
};
