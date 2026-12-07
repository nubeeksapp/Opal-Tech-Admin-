import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, AlertCircle, CheckCircle2, ShieldAlert, ArrowRight } from 'lucide-react';
import { APP_NAME, PANEL_LABEL } from '../config/appConfig';
import { LogoTile } from '../components/ui/LogoTile';
import { Button } from '../components/ui/Button';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { checkIsAdmin, supabase } from '../lib/supabase';

export const ResetPasswordPage: React.FC = () => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [userIsAdmin, setUserIsAdmin] = useState<boolean | null>(null);
  const [hasValidSession, setHasValidSession] = useState<boolean | null>(null);

  const { updatePassword, user, isConfigured } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();

  useEffect(() => {
    // Check if a recovery session is active or available in URL hash/storage
    if (!isConfigured) {
      // In preview demo mode, allow resetting
      setHasValidSession(true);
      return;
    }

    supabase.auth.getSession().then(({ data: { session }, error }) => {
      if (error) {
        console.error('Error checking recovery session:', error);
        setHasValidSession(false);
        return;
      }
      // Check if session exists or if URL has access_token/recovery
      const isRecoveryInHash = window.location.hash.includes('access_token') ||
        window.location.hash.includes('type=recovery') ||
        window.location.search.includes('code=');

      if (session || isRecoveryInHash) {
        setHasValidSession(true);
      } else {
        // Wait briefly in case Supabase client is asynchronously exchanging hash tokens
        const timer = setTimeout(() => {
          supabase.auth.getSession().then(({ data: { session: retrySession } }) => {
            setHasValidSession(Boolean(retrySession));
          });
        }, 1200);
        return () => clearTimeout(timer);
      }
    });
  }, [isConfigured]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (newPassword.length < 6) {
      setErrorMessage('Password must be at least 6 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage('Passwords do not match. Please verify both fields.');
      return;
    }

    setIsSubmitting(true);

    try {
      const result = await updatePassword(newPassword);

      if (!result.success) {
        const errorText = result.error || 'Failed to update password.';
        setErrorMessage(errorText);
        showToast(errorText, 'error');
        setIsSubmitting(false);
        return;
      }

      // Check admin status for the authenticated user
      const { isAdmin } = await checkIsAdmin();
      setUserIsAdmin(Boolean(isAdmin));
      setIsSuccess(true);
      showToast('Password updated successfully!', 'success');
    } catch (err: any) {
      const msg = err?.message || 'An error occurred while setting the new password.';
      setErrorMessage(msg);
      showToast(msg, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0E1A] flex items-center justify-center p-4">
      <div className="w-full max-w-[420px]">
        {/* Main Card */}
        <div className="app-card p-6 sm:p-8 shadow-2xl">
          {/* Header block with LogoTile */}
          <div className="flex flex-col items-center text-center mb-6">
            <LogoTile size="lg" className="mb-3" />
            <h1 className="text-white text-[20px] font-bold tracking-tight">
              {APP_NAME}
            </h1>
            <p className="text-[#8A93A8] text-[12px] font-semibold tracking-[0.12em] uppercase mt-0.5">
              {PANEL_LABEL} • Password Recovery
            </p>
          </div>

          {/* Success State */}
          {isSuccess ? (
            <div className="space-y-5 text-center">
              <div className="w-12 h-12 rounded-full bg-[#0E281E] border border-[#1B4D3E] text-[#3DDC84] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>

              <div>
                <h2 className="text-white text-lg font-bold">Password Updated</h2>
                <p className="text-sm text-[#8A93A8] mt-1">
                  Your new Supabase password has been securely saved.
                </p>
              </div>

              {userIsAdmin === false ? (
                /* Account lacks admin role warning */
                <div className="text-left p-3.5 rounded-[12px] bg-[#2A1118] border border-[#4A1D26] text-xs text-[#FF8585] space-y-2">
                  <div className="flex items-center gap-2 font-semibold text-[#FF6B6B]">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>Admin Authorization Required</span>
                  </div>
                  <p className="leading-relaxed">
                    This Supabase account ({user?.email || 'nbekele79@gmail.com'}) does not have an admin entry in <code className="text-white bg-[#1A2132] px-1 py-0.5 rounded">public.admins</code>.
                  </p>
                  <p className="leading-relaxed text-[#C5CCE0]">
                    To access the admin panel, run this SQL in your Supabase SQL editor:
                  </p>
                  <pre className="p-2 bg-[#0A0E1A] rounded text-[11px] text-[#FFD60A] overflow-x-auto">
                    {`INSERT INTO public.admins (user_id)\nVALUES ('2d65daf8-cfe9-4c78-9ae4-4c328d865558');`}
                  </pre>
                  <Button
                    type="button"
                    variant="secondary"
                    className="w-full text-xs mt-2"
                    onClick={() => navigate('/login')}
                  >
                    Go to Login
                  </Button>
                </div>
              ) : (
                /* Admin authorized */
                <div className="pt-2">
                  <Button
                    type="button"
                    variant="primary"
                    className="w-full"
                    onClick={() => navigate('/')}
                  >
                    Continue to Dashboard <ArrowRight className="w-4 h-4 ml-1.5" />
                  </Button>
                </div>
              )}
            </div>
          ) : hasValidSession === false ? (
            /* No valid recovery session detected */
            <div className="space-y-4 text-center">
              <div className="p-3.5 rounded-[12px] bg-[#2A1118] border border-[#4A1D26] text-xs text-[#FF8585] flex flex-col items-center gap-2">
                <AlertCircle className="w-5 h-5 text-[#FF6B6B]" />
                <span className="font-semibold text-white">Invalid or Expired Link</span>
                <p className="leading-relaxed text-[#C5CCE0]">
                  No active password recovery session was detected. Recovery links can only be used once and expire after a short period.
                </p>
              </div>

              <Button
                type="button"
                variant="primary"
                className="w-full text-xs"
                onClick={() => navigate('/login')}
              >
                Request a New Link at Login
              </Button>
            </div>
          ) : (
            /* New Password Form */
            <div>
              <div className="mb-4">
                <h2 className="text-white text-base font-semibold">Create New Password</h2>
                <p className="text-[#8A93A8] text-xs mt-1 leading-relaxed">
                  Enter and confirm your new administrator password below.
                </p>
              </div>

              {/* Error Banner */}
              {errorMessage && (
                <div className="mb-5 p-3 rounded-[10px] bg-[#2A1118] border border-[#4A1D26] text-[#FF6B6B] text-sm flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#FF6B6B]" />
                  <div className="leading-snug">{errorMessage}</div>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* New Password Field */}
                <div>
                  <label htmlFor="reset-new-password" className="field-label">
                    New Password (min 6 characters)<span className="required"> *</span>
                  </label>
                  <div className="relative">
                    <input
                      id="reset-new-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="custom-input w-full pr-11"
                      disabled={isSubmitting}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5A6378] hover:text-[#8A93A8] transition-colors p-1"
                      tabIndex={-1}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                {/* Confirm Password Field */}
                <div>
                  <label htmlFor="reset-confirm-password" className="field-label">
                    Confirm New Password<span className="required"> *</span>
                  </label>
                  <div className="relative">
                    <input
                      id="reset-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="custom-input w-full pr-11"
                      disabled={isSubmitting}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5A6378] hover:text-[#8A93A8] transition-colors p-1"
                      tabIndex={-1}
                      aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-5 h-5" />
                      ) : (
                        <Eye className="w-5 h-5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Submit Button */}
                <div className="pt-2 flex flex-col gap-2">
                  <Button
                    type="submit"
                    variant="primary"
                    isLoading={isSubmitting}
                    className="w-full"
                  >
                    Set New Password
                  </Button>
                  <button
                    type="button"
                    onClick={() => navigate('/login')}
                    className="text-xs text-[#8A93A8] hover:text-white transition-colors py-2 text-center"
                    disabled={isSubmitting}
                  >
                    ← Back to Login
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>

        {/* Footer info */}
        <div className="mt-4 text-center">
          <p className="text-xs text-[#5A6378]">
            Protected Administrator Portal • Dark Theme Only
          </p>
        </div>
      </div>
    </div>
  );
};
