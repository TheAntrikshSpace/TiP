import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, KeyRound, Mail, ShieldCheck, X } from 'lucide-react';
import type { StaffStatus, User } from '../types.ts';

interface AuthPanelProps {
  onSuccess: (token: string, user: User) => void;
  onClose?: () => void;
  inline?: boolean;
  defaultIdentifier?: string;
}

type AuthStep = 'unified' | 'password' | 'otp' | 'reset' | 'google';

export const AuthPanel: React.FC<AuthPanelProps> = ({
  onSuccess,
  onClose,
  inline = false,
  defaultIdentifier = '',
}) => {
  const [step, setStep] = useState<AuthStep>('unified');
  const [identifier, setIdentifier] = useState(defaultIdentifier);
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [previewOtp, setPreviewOtp] = useState('');
  const [isNewCustomer, setIsNewCustomer] = useState(false);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [mobile, setMobile] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);

  const [googleEmail, setGoogleEmail] = useState('');
  const [googleName, setGoogleName] = useState('');
  const [googleMobile, setGoogleMobile] = useState('');

  const [staffStatus, setStaffStatus] = useState<StaffStatus | null>(null);
  const [showStaffSetup, setShowStaffSetup] = useState(false);
  const [setupRole, setSetupRole] = useState<'owner' | 'reception'>('owner');
  const [setupStaffId, setSetupStaffId] = useState('');
  const [setupPassword, setSetupPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    fetch('/api/auth/staff-status')
      .then((r) => r.json())
      .then((data: StaffStatus) => {
        setStaffStatus(data);
        if (!data.ownerConfigured) setSetupRole('owner');
        else if (!data.receptionConfigured) setSetupRole('reception');
      })
      .catch(() => {});
  }, []);

  const handleUnifiedSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    const idTrim = identifier.trim();
    if (!idTrim) {
      setError('Please enter your Email or Staff ID.');
      return;
    }

    if (password) {
      setLoading(true);
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: idTrim, password }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Sign in failed');
        } else {
          onSuccess(data.token, data.user);
        }
      } catch {
        setError('Network error. Please try again.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!idTrim.includes('@')) {
      setError('Please enter your password for a Staff ID, or enter a valid email address.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/check-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: idTrim }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Please check your email address.');
        return;
      }

      if (data.exists && data.hasPassword) {
        setIsNewCustomer(false);
        setStep('password');
      } else {
        setIsNewCustomer(!data.exists);
        await sendOtpToEmail(idTrim, 'otp');
      }
    } catch {
      setError('Could not verify email. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const sendOtpToEmail = async (emailAddr: string, nextStep: 'otp' | 'reset') => {
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailAddr }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not send code.');
        return;
      }
      setPreviewOtp(data.previewCode || '');
      setStep(nextStep);
    } catch {
      setError('Failed to send verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Incorrect password.');
      } else {
        onSuccess(data.token, data.user);
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (isNewCustomer) {
      if (!firstName.trim() || mobile.trim().length < 7) {
        setError('Please enter your first name and mobile number to complete registration.');
        return;
      }
      if (!termsAccepted) {
        setError('Please check the Terms & Conditions and Liability Waiver box.');
        return;
      }
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: identifier.trim(),
          code: otpCode.trim(),
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          mobile: mobile.trim(),
          marketingOptIn,
          termsAccepted,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.needsProfile) setIsNewCustomer(true);
        setError(data.error || 'Verification failed.');
      } else {
        onSuccess(data.token, data.user);
      }
    } catch {
      setError('Network error while verifying code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: identifier.trim(),
          code: otpCode.trim(),
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not reset password.');
      } else {
        setPassword('');
        setOtpCode('');
        setNewPassword('');
        setInfoMsg('Password reset! Sign in with your new password.');
        setStep('password');
      }
    } catch {
      setError('Network error resetting password.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!googleEmail.trim().includes('@')) {
      setError('Please enter a valid Google email address.');
      return;
    }
    setLoading(true);
    try {
      const parts = googleName.trim().split(' ');
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: googleEmail.trim(),
          firstName: parts[0] || googleEmail.split('@')[0],
          lastName: parts.slice(1).join(' '),
          mobile: googleMobile.trim(),
          marketingOptIn,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Google sign-in failed.');
      } else {
        onSuccess(data.token, data.user);
      }
    } catch {
      setError('Network error during Google sign-in.');
    } finally {
      setLoading(false);
    }
  };

  const handleStaffClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/staff-setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: setupRole,
          staffId: setupStaffId.trim(),
          password: setupPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Setup failed');
      } else {
        onSuccess(data.token, data.user);
      }
    } catch {
      setError('Network error during staff setup.');
    } finally {
      setLoading(false);
    }
  };

  const needsFirstRunStaffSetup =
    staffStatus && (!staffStatus.ownerConfigured || !staffStatus.receptionConfigured);

  return (
    <div className={inline ? 'w-full' : 'w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200/80 overflow-hidden'}>
      {!inline && (
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 bg-[#FAFBFD]">
          <div>
            <h2 className="font-display text-xl font-extrabold text-[#1E1E1E]">
              Sign in to Tidy Paws
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Customers, Reception &amp; Owner access
            </p>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close login modal"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-500 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      )}

      <div className={inline ? 'space-y-4' : 'p-6 space-y-5'}>
        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 text-sm font-medium">
            {error}
          </div>
        )}
        {infoMsg && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 text-sm font-medium">
            {infoMsg}
          </div>
        )}

        {step === 'unified' && (
          <form onSubmit={handleUnifiedSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-[#1E1E1E] mb-1.5">
                Email Address or Staff ID
              </label>
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="you@example.com or Staff ID"
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-base text-[#1E1E1E] focus:outline-none focus:ring-2 focus:ring-[#0095D9]"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#1E1E1E] mb-1.5">
                Password <span className="text-xs font-normal text-slate-500">(optional for customers—we can send an OTP)</span>
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password (required for Owner / Reception)"
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-base text-[#1E1E1E] focus:outline-none focus:ring-2 focus:ring-[#0095D9]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] bg-[#0095D9] hover:bg-[#007eb8] disabled:opacity-60 text-white font-display font-bold text-sm rounded-full flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>{loading ? 'Checking...' : password ? 'Sign In' : 'Continue with Email + OTP'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-slate-200" />
              <span className="flex-shrink mx-3 text-xs text-slate-400 font-medium">or</span>
              <div className="flex-grow border-t border-slate-200" />
            </div>

            <button
              type="button"
              onClick={() => {
                setError('');
                setStep('google');
              }}
              className="w-full min-h-[44px] border border-slate-300 hover:border-slate-400 bg-white text-[#1E1E1E] font-semibold text-sm rounded-full flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.7 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.6c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.6-5.2 3.6-8.7z" />
                <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-3l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.2v3.1C3.2 21.3 7.3 24 12 24z" />
                <path fill="#FBBC05" d="M5.3 14.2c-.2-.7-.4-1.5-.4-2.2s.2-1.5.4-2.2V6.7H1.2C.4 8.3 0 10.1 0 12s.4 3.7 1.2 5.3l4.1-3.1z" />
                <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C17.9 1.2 15.2 0 12 0 7.3 0 3.2 2.7 1.2 6.7l4.1 3.1c.9-2.9 3.6-5 6.7-5z" />
              </svg>
              <span>Continue with Google</span>
            </button>
          </form>
        )}

        {step === 'password' && (
          <form onSubmit={handlePasswordLogin} className="space-y-4">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-slate-600 truncate">{identifier}</span>
              <button
                type="button"
                onClick={() => setStep('unified')}
                className="text-[#0095D9] font-semibold cursor-pointer"
              >
                Change
              </button>
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#1E1E1E] mb-1.5">
                Account Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="Enter your password"
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-base text-[#1E1E1E] focus:outline-none focus:ring-2 focus:ring-[#0095D9]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] bg-[#0095D9] hover:bg-[#007eb8] text-white font-display font-bold text-sm rounded-full cursor-pointer"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
            <div className="flex flex-col sm:flex-row gap-2 justify-between text-xs pt-1">
              <button
                type="button"
                onClick={() => sendOtpToEmail(identifier.trim(), 'otp')}
                className="font-semibold text-[#0095D9] hover:underline py-1.5 cursor-pointer"
              >
                Sign in with 6-digit Email OTP
              </button>
              <button
                type="button"
                onClick={() => sendOtpToEmail(identifier.trim(), 'reset')}
                className="font-semibold text-[#EC2E8A] hover:underline py-1.5 cursor-pointer"
              >
                Forgot password? Reset via OTP
              </button>
            </div>
          </form>
        )}

        {step === 'otp' && (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="rounded-xl bg-[#BCE0F2]/30 border border-[#BCE0F2] p-3.5 text-sm text-[#1E1E1E]">
              <div className="flex items-center gap-2 font-semibold">
                <Mail className="w-4 h-4 text-[#0095D9]" />
                <span>{isNewCustomer ? "We'll set you up—no password needed" : '6-Digit Verification Code Sent'}</span>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Code expires in 10 minutes (sent to <strong>{identifier}</strong>).
              </p>
              {previewOtp && (
                <p className="text-xs font-mono-num text-[#0095D9] font-bold mt-1.5">
                  Standby Dev OTP Code: {previewOtp}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#1E1E1E] mb-1.5">
                6-Digit Verification Code
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                required
                placeholder="123456"
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-base font-mono-num tracking-widest text-[#1E1E1E] focus:outline-none focus:ring-2 focus:ring-[#0095D9]"
              />
            </div>

            {isNewCustomer && (
              <div className="space-y-3 pt-1 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-500">One-Time Customer Registration</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">First Name *</label>
                    <input
                      type="text"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      required
                      placeholder="First name"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-[#0095D9]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Last Name</label>
                    <input
                      type="text"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Last name"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-[#0095D9]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">WhatsApp Mobile Number *</label>
                  <input
                    type="tel"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    required
                    placeholder="+91 98765 43210"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-[#0095D9]"
                  />
                </div>

                {/* Mandatory Unchecked Terms + Optional Marketing Opt-in */}
                <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(e) => setTermsAccepted(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded accent-[#0095D9] cursor-pointer shrink-0"
                  />
                  <span>
                    I have read and agree to the Tidy Paws Terms &amp; Conditions, Pet Grooming Consent &amp; Liability Waiver. *
                  </span>
                </label>

                <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={marketingOptIn}
                    onChange={(e) => setMarketingOptIn(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded accent-[#EC2E8A] cursor-pointer shrink-0"
                  />
                  <span>Send me WhatsApp spa reminders &amp; seasonal offers (optional).</span>
                </label>
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setStep('unified')}
                className="px-4 min-h-[48px] rounded-full border border-slate-200 text-sm font-semibold text-slate-600 cursor-pointer"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 min-h-[48px] bg-[#0095D9] hover:bg-[#007eb8] text-white font-display font-bold text-sm rounded-full flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{loading ? 'Verifying...' : 'Verify & Continue'}</span>
              </button>
            </div>
          </form>
        )}

        {step === 'reset' && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="rounded-xl bg-[#E6C4D8]/35 border border-[#E6C4D8] p-3.5 text-sm text-[#1E1E1E]">
              <p className="font-semibold">Reset Password via Email OTP</p>
              <p className="text-xs text-slate-600 mt-0.5">Code sent to {identifier}</p>
              {previewOtp && (
                <p className="text-xs font-mono-num text-[#EC2E8A] font-bold mt-1">
                  Standby Dev OTP Code: {previewOtp}
                </p>
              )}
            </div>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
              required
              placeholder="6-digit OTP code"
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 text-base font-mono-num tracking-widest"
            />
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              minLength={8}
              placeholder="New password (min 8 chars)"
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 text-base"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setStep('password')}
                className="px-4 min-h-[44px] rounded-full border border-slate-200 text-sm font-semibold text-slate-600 cursor-pointer"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 min-h-[44px] rounded-full bg-[#EC2E8A] text-white text-sm font-bold cursor-pointer"
              >
                {loading ? 'Updating...' : 'Reset Password'}
              </button>
            </div>
          </form>
        )}

        {step === 'google' && (
          <form onSubmit={handleGoogleSignIn} className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-[#1E1E1E]">Continue with Google</p>
              <button
                type="button"
                onClick={() => setStep('unified')}
                className="text-xs font-semibold text-[#0095D9] cursor-pointer"
              >
                Back
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Google Email *</label>
              <input
                type="email"
                value={googleEmail}
                onChange={(e) => setGoogleEmail(e.target.value)}
                required
                placeholder="name@gmail.com"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-[#0095D9]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  value={googleName}
                  onChange={(e) => setGoogleName(e.target.value)}
                  placeholder="Your name"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-[#0095D9]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">WhatsApp Mobile</label>
                <input
                  type="tel"
                  value={googleMobile}
                  onChange={(e) => setGoogleMobile(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-[#0095D9]"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] bg-[#1E1E1E] hover:bg-[#0095D9] text-white font-display font-bold text-sm rounded-full cursor-pointer"
            >
              {loading ? 'Signing in...' : 'Sign in with Google'}
            </button>
          </form>
        )}

        {/* First-Run Staff Setup */}
        {!inline && needsFirstRunStaffSetup && (
          <div className="pt-3 border-t border-slate-200/80">
            <button
              type="button"
              onClick={() => setShowStaffSetup((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-semibold text-slate-600 hover:text-[#0095D9] py-2 cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" />
                First-Time Owner / Reception Setup
              </span>
              <span>{showStaffSetup ? 'Hide' : 'Configure'}</span>
            </button>

            {showStaffSetup && (
              <form onSubmit={handleStaffClaim} className="mt-3 space-y-3 rounded-2xl bg-[#FAFBFD] border border-slate-200 p-4">
                <p className="text-xs text-slate-600">
                  Set your salon Owner or Reception credentials once to enable staff dashboards.
                </p>
                <div className="flex gap-2">
                  {!staffStatus?.ownerConfigured && (
                    <button
                      type="button"
                      onClick={() => setSetupRole('owner')}
                      className={`flex-1 py-2 rounded-lg text-xs font-bold cursor-pointer min-h-[40px] ${
                        setupRole === 'owner' ? 'bg-[#1E1E1E] text-white' : 'bg-white border border-slate-200 text-slate-700'
                      }`}
                    >
                      Claim Owner
                    </button>
                  )}
                  {!staffStatus?.receptionConfigured && (
                    <button
                      type="button"
                      onClick={() => setSetupRole('reception')}
                      className={`flex-1 py-2 rounded-lg text-xs font-bold cursor-pointer min-h-[40px] ${
                        setupRole === 'reception' ? 'bg-[#0095D9] text-white' : 'bg-white border border-slate-200 text-slate-700'
                      }`}
                    >
                      Claim Reception
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={setupStaffId}
                  onChange={(e) => setSetupStaffId(e.target.value)}
                  required
                  placeholder={setupRole === 'owner' ? 'Choose Owner ID (e.g. owner-spa)' : 'Choose Reception ID (e.g. desk-01)'}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-base"
                />
                <input
                  type="password"
                  value={setupPassword}
                  onChange={(e) => setSetupPassword(e.target.value)}
                  required
                  minLength={6}
                  placeholder="Choose Password (min 6 chars)"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-base"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[44px] rounded-full bg-[#EC2E8A] hover:bg-[#d12478] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Save &amp; Sign In as {setupRole === 'owner' ? 'Owner' : 'Reception'}</span>
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (token: string, user: User) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose, onSuccess }) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div className="w-full max-w-md my-8" onClick={(e) => e.stopPropagation()}>
        <AuthPanel onClose={onClose} onSuccess={onSuccess} />
      </div>
    </div>
  );
};
