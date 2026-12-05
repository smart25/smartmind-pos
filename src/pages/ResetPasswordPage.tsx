import React, { useEffect, useState } from 'react';
import {
  verifyPasswordResetCode,
  confirmPasswordReset,
} from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ArrowLeft,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  SMARTMIND_LOGO_URL,
  SMARTMIND_FALLBACK_LOGO_URL,
} from '../constants/branding';

interface ResetPasswordPageProps {
  oobCode: string;
  onReturnToLogin: () => void;
}

export const ResetPasswordPage: React.FC<ResetPasswordPageProps> = ({
  oobCode,
  onReturnToLogin,
}) => {
  const [verifying, setVerifying] = useState(true);
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const email = await verifyPasswordResetCode(auth, oobCode);
        if (!active) return;
        setVerifiedEmail(email);
      } catch (err: any) {
        if (!active) return;
        setErrorMessage(
          'This password reset link is invalid or has expired. Please request a new password reset link from the Sign In page.'
        );
      } finally {
        if (active) setVerifying(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [oobCode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmed = newPassword.trim();
    if (trimmed.length < 6) {
      setErrorMessage('New password must be at least 6 characters long.');
      return;
    }
    if (trimmed !== confirmPassword.trim()) {
      setErrorMessage('Passwords do not match. Please re-enter carefully.');
      return;
    }

    setSubmitting(true);
    try {
      await confirmPasswordReset(auth, oobCode, trimmed);
      setCompleted(true);
    } catch (err: any) {
      setErrorMessage(
        err?.message ||
          'Unable to reset password. The reset link may have expired.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center items-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-lg overflow-hidden">
        <div className="bg-slate-900 px-6 py-5 flex items-center gap-3">
          <img
            src={SMARTMIND_LOGO_URL}
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src =
                SMARTMIND_FALLBACK_LOGO_URL;
            }}
            alt="SmartMind POS"
            className="w-10 h-10 rounded-xl bg-white p-1 object-contain"
          />
          <div>
            <h1 className="text-base font-display font-bold text-white">
              SmartMind POS
            </h1>
            <p className="text-xs text-slate-400">
              Secure Account Password Reset
            </p>
          </div>
        </div>

        <div className="p-6 space-y-4">
          {verifying ? (
            <div className="py-8 text-center space-y-2">
              <div className="w-8 h-8 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs text-slate-600 font-medium">
                Verifying your reset link...
              </p>
            </div>
          ) : completed ? (
            <div className="space-y-4 text-center py-4">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Password Updated Successfully
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  Your password for <strong>{verifiedEmail}</strong> has been
                  reset. You can now sign in with your new password.
                </p>
              </div>
              <button
                type="button"
                onClick={onReturnToLogin}
                className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm rounded-lg cursor-pointer transition-colors"
              >
                Go to Sign In
              </button>
            </div>
          ) : !verifiedEmail ? (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
              <button
                type="button"
                onClick={onReturnToLogin}
                className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-lg flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Sign In</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  Setting new password for{' '}
                  <strong className="font-mono">{verifiedEmail}</strong>
                </span>
              </div>

              {errorMessage && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password (min 6 characters)"
                    className="w-full pl-9 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    required
                    minLength={6}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    required
                    minLength={6}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold text-sm rounded-lg cursor-pointer transition-colors"
              >
                {submitting ? 'Saving New Password...' : 'Save New Password'}
              </button>

              <button
                type="button"
                onClick={onReturnToLogin}
                className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Cancel &amp; Return to Sign In
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
