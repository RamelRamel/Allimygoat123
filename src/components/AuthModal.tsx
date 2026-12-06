import { useEffect, useState } from 'react';
import { Fingerprint, KeyRound, Lock, ShieldCheck, Smartphone, X } from 'lucide-react';
import { type AuthModalTab, useAuth } from '../context/AuthContext';
import type { UserRole } from '../types/civic';

export function AuthModal() {
  const {
    authModalOpen,
    authModalTab,
    closeAuthModal,
    loginWithPassword,
    complete2faLogin,
    registerAccount,
    loginWithOtp,
    loginWithPasskey,
  } = useAuth();

  const [tab, setTab] = useState<AuthModalTab>(authModalTab);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<UserRole>('citizen');

  // 2FA step state
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');

  // OTP state
  const [otpChallengeId, setOtpChallengeId] = useState<string | null>(null);
  const [otpPreviewCode, setOtpPreviewCode] = useState<string | null>(null);
  const [otpInputCode, setOtpInputCode] = useState('');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (authModalOpen) {
      setTab(authModalTab);
      setErrorMsg(null);
      setMfaChallengeToken(null);
      setTotpCode('');
      setOtpChallengeId(null);
      setOtpPreviewCode(null);
      setOtpInputCode('');
    }
  }, [authModalOpen, authModalTab]);

  if (!authModalOpen) return null;

  const passwordChecks = [
    { label: '10+ characters', ok: password.length >= 10 },
    { label: 'Uppercase letter', ok: /[A-Z]/.test(password) },
    { label: 'Lowercase letter', ok: /[a-z]/.test(password) },
    { label: 'Number', ok: /[0-9]/.test(password) },
    { label: 'Symbol', ok: /[^A-Za-z0-9]/.test(password) },
  ];

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await loginWithPassword(email, password);
      if (res.mfaRequired && res.mfaChallengeToken) {
        setMfaChallengeToken(res.mfaChallengeToken);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handle2faSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaChallengeToken) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      await complete2faLogin(mfaChallengeToken, totpCode);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid 2FA code.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      await registerAccount(email, password, displayName, role);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await fetch('/api/auth/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, purpose: 'login' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not issue OTP code.');
      setOtpChallengeId(data.challengeId);
      setOtpPreviewCode(data.previewDispatchCode);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'OTP request failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpChallengeId) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      await loginWithOtp(otpChallengeId, otpInputCode);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasskeySignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      await loginWithPasskey(email.trim() || undefined);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Passkey authentication failed.';
      setErrorMsg(
        msg.includes('not allowed') || msg.includes('Permissions')
          ? 'Browser passkey prompt was blocked in this embedded frame or cancelled. You can use Password + 2FA or OTP Code instead.'
          : msg
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B1F3A]/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="bg-white border border-slate-300 w-full max-w-lg shadow-xl">
        <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between gap-4 bg-[#0B1F3A] text-white">
          <div>
            <h2 id="auth-modal-title" className="font-serif text-xl font-semibold">
              KnowYourRep Account Security
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Password, 2FA Authenticator, OTP Code & Passkey Sign-In
            </p>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Close sign in dialog"
            className="p-1.5 text-slate-300 hover:text-white rounded"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Segmented Method Tabs */}
          {!mfaChallengeToken && (
            <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-md text-xs">
              {(
                [
                  { id: 'signin', label: 'Password' },
                  { id: 'register', label: 'Register' },
                  { id: 'otp', label: 'OTP Code' },
                  { id: 'passkey', label: 'Passkey' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setErrorMsg(null);
                  }}
                  className={`py-2 font-medium rounded transition-colors whitespace-nowrap ${
                    tab === item.id
                      ? 'bg-[#0B1F3A] text-white'
                      : 'text-slate-600 hover:text-[#0B1F3A]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}

          {errorMsg && (
            <div role="alert" className="p-3 border border-rose-300 bg-rose-50 text-rose-900 text-xs">
              {errorMsg}
            </div>
          )}

          {/* 2FA Step-Up Challenge */}
          {mfaChallengeToken ? (
            <form onSubmit={handle2faSubmit} className="space-y-4">
              <div className="flex items-start gap-3 p-3.5 bg-slate-50 border border-slate-200 text-xs text-slate-700">
                <Smartphone className="w-4 h-4 text-[#0B1F3A] shrink-0 mt-0.5" />
                <span>
                  Two-factor authentication is active on this account. Enter the 6-digit code from your authenticator app or a single-use backup code.
                </span>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  2FA Authenticator or Backup Code
                </label>
                <input
                  type="text"
                  required
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="123456 or ABCD-EF12"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tracking-widest border border-slate-300 rounded-md"
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setMfaChallengeToken(null);
                    setTotpCode('');
                  }}
                  className="text-xs text-slate-600 hover:text-[#0B1F3A]"
                >
                  Back to Password
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2.5 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md disabled:opacity-50"
                >
                  {busy ? 'Verifying...' : 'Verify 2FA Code'}
                </button>
              </div>
            </form>
          ) : tab === 'signin' ? (
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="juan.delacruz@example.ph"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md disabled:opacity-50"
              >
                <Lock className="w-4 h-4" />
                {busy ? 'Signing In...' : 'Sign In with Password'}
              </button>
            </form>
          ) : tab === 'register' ? (
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Maria Clara Reyes"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Account Role
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                  >
                    <option value="citizen">Citizen Voter</option>
                    <option value="gatherer">Civic Data Gatherer</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="maria.reyes@example.ph"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Strong Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a strong password"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
                <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px]">
                  {passwordChecks.map((chk) => (
                    <span
                      key={chk.label}
                      className={chk.ok ? 'text-emerald-800 font-medium' : 'text-slate-500'}
                    >
                      {chk.ok ? '✓' : '○'} {chk.label}
                    </span>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4" />
                {busy ? 'Creating Account...' : 'Create Secured Account'}
              </button>
            </form>
          ) : tab === 'otp' ? (
            <div className="space-y-4">
              {!otpChallengeId ? (
                <form onSubmit={handleRequestOtp} className="space-y-4">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Sign in without typing your password by requesting a single-use 6-digit OTP verification code valid for 5 minutes.
                  </p>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Registered Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="your.email@example.ph"
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md disabled:opacity-50"
                  >
                    <KeyRound className="w-4 h-4" />
                    {busy ? 'Generating OTP...' : 'Generate 6-Digit OTP Code'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  {otpPreviewCode && (
                    <div className="p-3.5 bg-slate-50 border border-slate-300 text-xs space-y-1">
                      <div className="font-semibold text-[#0B1F3A]">
                        Verification Code Dispatch (Preview Sandbox)
                      </div>
                      <p className="text-slate-600">
                        Your 6-digit OTP code is:{' '}
                        <span className="font-mono font-bold text-base text-[#0B1F3A] tracking-widest">
                          {otpPreviewCode}
                        </span>
                      </p>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Enter 6-Digit OTP Code
                    </label>
                    <input
                      type="text"
                      required
                      pattern="\d{6}"
                      maxLength={6}
                      value={otpInputCode}
                      onChange={(e) => setOtpInputCode(e.target.value)}
                      placeholder="000000"
                      className="w-full px-3.5 py-2.5 text-sm font-mono tracking-widest border border-slate-300 rounded-md"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setOtpChallengeId(null);
                        setOtpPreviewCode(null);
                      }}
                      className="text-xs text-slate-600 hover:text-[#0B1F3A]"
                    >
                      Request New Code
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-5 py-2.5 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md disabled:opacity-50"
                    >
                      {busy ? 'Verifying...' : 'Verify & Sign In'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            <form onSubmit={handlePasskeySignIn} className="space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Authenticate with a registered WebAuthn / FIDO2 device passkey (biometric or security key). Leave email blank for discoverable credentials or enter your registered email.
              </p>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Account Email (Optional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="your.email@example.ph"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md disabled:opacity-50"
              >
                <Fingerprint className="w-4 h-4" />
                {busy ? 'Waiting for Passkey...' : 'Sign In with Passkey'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
