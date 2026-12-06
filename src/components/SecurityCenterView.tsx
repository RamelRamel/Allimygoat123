import { useState } from 'react';
import { startRegistration } from '@simplewebauthn/browser';
import {
  CheckCircle2,
  EyeOff,
  Fingerprint,
  KeyRound,
  Lock,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { UserProfileView } from '../types/civic';

export function SecurityCenterView() {
  const {
    isAuthenticated,
    user,
    openAuthModal,
    apiFetch,
    setUserProfile,
    logout,
  } = useAuth();

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  // 2FA TOTP setup state
  const [totpSetup, setTotpSetup] = useState<{
    secret: string;
    qrDataUrl: string;
  } | null>(null);
  const [totpVerifyCode, setTotpVerifyCode] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [disable2faPassword, setDisable2faPassword] = useState('');
  const [busy2fa, setBusy2fa] = useState(false);

  // Step-up OTP verification state
  const [stepUpChallengeId, setStepUpChallengeId] = useState<string | null>(null);
  const [stepUpPreviewCode, setStepUpPreviewCode] = useState<string | null>(null);
  const [stepUpInput, setStepUpInput] = useState('');
  const [stepUpVerifiedAt, setStepUpVerifiedAt] = useState<string | null>(null);
  const [busyOtp, setBusyOtp] = useState(false);

  // Passkey registration state
  const [passkeyLabel, setPasskeyLabel] = useState('Workstation / Biometric Key');
  const [busyPasskey, setBusyPasskey] = useState(false);

  if (!isAuthenticated || !user) {
    return (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
        <div className="pb-8 border-b border-slate-200 max-w-3xl">
          <p className="text-xs tracking-widest uppercase text-slate-500 font-medium">
            Website Security & Account Protection
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#0B1F3A] text-balance">
            Privacy, Safety & Multi-Factor Security Architecture
          </h1>
          <p className="mt-3 text-base text-slate-600 leading-relaxed">
            Sign in or register an account to configure your password, 2FA authenticator app, one-time OTP verification codes, hardware/biometric Passkeys, and forum identity privacy settings.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => openAuthModal('signin')}
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md"
            >
              Sign In with Password
            </button>
            <button
              type="button"
              onClick={() => openAuthModal('register')}
              className="px-5 py-2.5 text-sm font-medium text-[#0B1F3A] border border-slate-300 hover:border-[#0B1F3A] rounded-md"
            >
              Register New Account
            </button>
            <button
              type="button"
              onClick={() => openAuthModal('otp')}
              className="px-5 py-2.5 text-sm font-medium text-[#0B1F3A] border border-slate-300 hover:border-[#0B1F3A] rounded-md"
            >
              Sign In via OTP Code
            </button>
            <button
              type="button"
              onClick={() => openAuthModal('passkey')}
              className="px-5 py-2.5 text-sm font-medium text-[#0B1F3A] border border-slate-300 hover:border-[#0B1F3A] rounded-md"
            >
              Sign In via Passkey
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[
            {
              icon: EyeOff,
              title: 'Privacy & Safety',
              desc: 'Participate in public civic forums under a pseudonymous Civic ID, hide your email from contributor directories, and revoke active sessions anytime.',
            },
            {
              icon: Lock,
              title: 'Hardened Passwords',
              desc: 'Passwords are salted and hashed server-side using scrypt with strict complexity validation and automatic cross-session invalidation on change.',
            },
            {
              icon: Smartphone,
              title: '2FA Authenticator (TOTP)',
              desc: 'Pair standard RFC 6238 authenticator apps via QR code plus single-use cryptographic recovery codes.',
            },
            {
              icon: KeyRound,
              title: 'One-Time OTP Codes',
              desc: 'Time-limited 6-digit hashed OTP codes with 5-minute TTL and 5-attempt lockout for passwordless sign-in and step-up actions.',
            },
            {
              icon: Fingerprint,
              title: 'WebAuthn Passkeys',
              desc: 'Register phishing-resistant FIDO2 platform biometrics or hardware security keys verified directly on the server.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="border border-slate-200 p-6 bg-white space-y-3">
                <Icon className="w-5 h-5 text-[#0B1F3A]" />
                <h2 className="font-serif text-xl font-semibold text-[#0B1F3A]">{item.title}</h2>
                <p className="text-sm text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setChangingPassword(true);
    try {
      const res = await apiFetch<{ user: UserProfileView }>('/api/auth/password/change', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setUserProfile(res.user);
      setCurrentPassword('');
      setNewPassword('');
      setStatusMsg('Password updated. Other active sessions were revoked.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setChangingPassword(false);
    }
  };

  const handleStart2faSetup = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setBusy2fa(true);
    try {
      const res = await apiFetch<{ secret: string; qrDataUrl: string }>('/api/auth/2fa/setup', {
        method: 'POST',
      });
      setTotpSetup(res);
      setBackupCodes(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to initialize 2FA setup.');
    } finally {
      setBusy2fa(false);
    }
  };

  const handleEnable2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy2fa(true);
    try {
      const res = await apiFetch<{ backupCodes: string[]; user: UserProfileView }>(
        '/api/auth/2fa/enable',
        {
          method: 'POST',
          body: JSON.stringify({ code: totpVerifyCode }),
        }
      );
      setUserProfile(res.user);
      setBackupCodes(res.backupCodes);
      setTotpSetup(null);
      setTotpVerifyCode('');
      setStatusMsg('Two-factor authentication is now enabled. Save your backup codes securely.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid 2FA verification code.');
    } finally {
      setBusy2fa(false);
    }
  };

  const handleDisable2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy2fa(true);
    try {
      const res = await apiFetch<{ user: UserProfileView }>('/api/auth/2fa/disable', {
        method: 'POST',
        body: JSON.stringify({ password: disable2faPassword }),
      });
      setUserProfile(res.user);
      setDisable2faPassword('');
      setBackupCodes(null);
      setStatusMsg('Two-factor authentication has been disabled.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not disable 2FA.');
    } finally {
      setBusy2fa(false);
    }
  };

  const handleRequestStepUpOtp = async () => {
    setErrorMsg(null);
    setBusyOtp(true);
    try {
      const res = await apiFetch<{ challengeId: string; previewDispatchCode: string }>(
        '/api/auth/otp/request',
        {
          method: 'POST',
          body: JSON.stringify({ email: user.email, purpose: 'step_up' }),
        }
      );
      setStepUpChallengeId(res.challengeId);
      setStepUpPreviewCode(res.previewDispatchCode);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate OTP code.');
    } finally {
      setBusyOtp(false);
    }
  };

  const handleVerifyStepUpOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stepUpChallengeId) return;
    setErrorMsg(null);
    setBusyOtp(true);
    try {
      await apiFetch('/api/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ challengeId: stepUpChallengeId, code: stepUpInput }),
      });
      setStepUpVerifiedAt(new Date().toLocaleTimeString());
      setStepUpChallengeId(null);
      setStepUpPreviewCode(null);
      setStepUpInput('');
      setStatusMsg('6-digit OTP step-up verification succeeded.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setBusyOtp(false);
    }
  };

  const handleRegisterPasskey = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setBusyPasskey(true);
    try {
      const options = await apiFetch<Parameters<typeof startRegistration>[0]['optionsJSON']>(
        '/api/auth/passkey/register/options',
        { method: 'POST' }
      );
      const attestation = await startRegistration({ optionsJSON: options });
      const res = await apiFetch<{ user: UserProfileView }>('/api/auth/passkey/register/verify', {
        method: 'POST',
        body: JSON.stringify({ response: attestation, label: passkeyLabel }),
      });
      setUserProfile(res.user);
      setStatusMsg(`Passkey "${passkeyLabel}" registered successfully.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Passkey registration failed.';
      setErrorMsg(
        msg.includes('not allowed') || msg.includes('Permissions')
          ? 'Browser WebAuthn passkey creation was blocked by this embedded iframe or cancelled. In a top-level HTTPS tab, your device authenticator will prompt normally.'
          : msg
      );
    } finally {
      setBusyPasskey(false);
    }
  };

  const handleDeletePasskey = async (credId: string) => {
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ user: UserProfileView }>(
        `/api/auth/passkeys/${encodeURIComponent(credId)}`,
        { method: 'DELETE' }
      );
      setUserProfile(res.user);
      setStatusMsg('Passkey removed from your account.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to remove passkey.');
    }
  };

  const handlePrivacyToggle = async (
    key: 'usePseudonymousHandleInForums' | 'hideEmailFromDirectory' | 'showGathererCredential',
    value: boolean
  ) => {
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ user: UserProfileView }>('/api/auth/privacy', {
        method: 'PATCH',
        body: JSON.stringify({ [key]: value }),
      });
      setUserProfile(res.user);
      setStatusMsg('Privacy preferences saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update privacy setting.');
    }
  };

  const handleRevokeOtherSessions = async () => {
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ user: UserProfileView; revokedCount: number }>(
        '/api/auth/sessions/revoke-others',
        { method: 'POST' }
      );
      setUserProfile(res.user);
      setStatusMsg(`Signed out ${res.revokedCount} other session(s).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to revoke sessions.');
    }
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-slate-200">
        <div>
          <p className="text-xs tracking-widest uppercase text-slate-500 font-medium">
            Account Security & Privacy Controls
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#0B1F3A]">
            {user.displayName}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            <span>{user.email}</span>
            <span className="mx-2">·</span>
            <span className="font-mono">{user.civicHandle}</span>
            <span className="mx-2">·</span>
            <span className="capitalize">{user.role} Account</span>
          </p>
        </div>

        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#0B1F3A] border border-slate-300 hover:border-[#0B1F3A] rounded-md whitespace-nowrap shrink-0 self-start md:self-auto"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>

      {errorMsg && (
        <div role="alert" className="p-4 border border-rose-300 bg-rose-50 text-rose-900 text-sm flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}
      {statusMsg && (
        <div role="status" className="p-4 border border-emerald-300 bg-emerald-50 text-emerald-900 text-sm flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{statusMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* 1. Privacy & Safety */}
        <div className="border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200">
            <EyeOff className="w-5 h-5 text-[#0B1F3A]" />
            <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">
              Privacy & Safety
            </h2>
          </div>

          <div className="space-y-4 text-sm">
            <label className="flex items-start justify-between gap-4 cursor-pointer">
              <div>
                <div className="font-medium text-[#0B1F3A]">
                  Use Pseudonymous Handle in Public Forums
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Posts display <span className="font-mono">{user.civicHandle}</span> instead of your real name to protect voter safety.
                </div>
              </div>
              <input
                type="checkbox"
                checked={user.privacy.usePseudonymousHandleInForums}
                onChange={(e) =>
                  handlePrivacyToggle('usePseudonymousHandleInForums', e.target.checked)
                }
                className="mt-1 h-4 w-4 accent-[#0B1F3A]"
              />
            </label>

            <label className="flex items-start justify-between gap-4 cursor-pointer pt-3 border-t border-slate-100">
              <div>
                <div className="font-medium text-[#0B1F3A]">
                  Hide Email from Public Contributor Directory
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Keep contact metadata strictly private to security and verification checks.
                </div>
              </div>
              <input
                type="checkbox"
                checked={user.privacy.hideEmailFromDirectory}
                onChange={(e) => handlePrivacyToggle('hideEmailFromDirectory', e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#0B1F3A]"
              />
            </label>

            <label className="flex items-start justify-between gap-4 cursor-pointer pt-3 border-t border-slate-100">
              <div>
                <div className="font-medium text-[#0B1F3A]">
                  Show Data Gatherer Role Attribution
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Display verified gatherer attribution alongside source citations you submit.
                </div>
              </div>
              <input
                type="checkbox"
                checked={user.privacy.showGathererCredential}
                onChange={(e) => handlePrivacyToggle('showGathererCredential', e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#0B1F3A]"
              />
            </label>
          </div>
        </div>

        {/* 2. Password Management */}
        <div className="border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200">
            <Lock className="w-5 h-5 text-[#0B1F3A]" />
            <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">
              Password Security
            </h2>
          </div>

          <form onSubmit={handleChangePassword} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Current Password
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                New Strong Password (10+ chars, upper, lower, number, symbol)
              </label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>

            <button
              type="submit"
              disabled={changingPassword}
              className="px-4 py-2 text-xs font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md disabled:opacity-50"
            >
              {changingPassword ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>

        {/* 3. Two-Factor Authentication (2FA TOTP) */}
        <div className="border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div className="flex items-center gap-2.5">
              <Smartphone className="w-5 h-5 text-[#0B1F3A]" />
              <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">
                Two-Factor Auth (2FA)
              </h2>
            </div>
            <span
              className={`text-xs font-semibold ${
                user.totpEnabled ? 'text-emerald-800' : 'text-slate-500'
              }`}
            >
              {user.totpEnabled ? 'Enabled' : 'Not Configured'}
            </span>
          </div>

          {!user.totpEnabled && !totpSetup && (
            <div className="space-y-4">
              <p className="text-sm text-slate-600 leading-relaxed">
                Require a 6-digit TOTP authenticator code whenever you sign in with your password.
              </p>
              <button
                type="button"
                disabled={busy2fa}
                onClick={handleStart2faSetup}
                className="px-4 py-2 text-xs font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md"
              >
                {busy2fa ? 'Generating...' : 'Configure 2FA Authenticator'}
              </button>
            </div>
          )}

          {totpSetup && (
            <form onSubmit={handleEnable2fa} className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-5 items-start">
                <img
                  src={totpSetup.qrDataUrl}
                  alt="2FA TOTP Authenticator QR Code"
                  className="w-36 h-36 border border-slate-200 shrink-0"
                />
                <div className="space-y-2 text-xs text-slate-600">
                  <p>
                    Scan this QR code in Google Authenticator, Authy, or 1Password, or enter the manual secret key below:
                  </p>
                  <div className="p-2 bg-slate-50 border border-slate-200 font-mono text-[#0B1F3A] break-all">
                    {totpSetup.secret}
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  required
                  pattern="\d{6}"
                  maxLength={6}
                  value={totpVerifyCode}
                  onChange={(e) => setTotpVerifyCode(e.target.value)}
                  placeholder="Enter 6-digit code"
                  className="flex-1 px-3 py-2 text-sm font-mono tracking-widest border border-slate-300 rounded-md"
                />
                <button
                  type="submit"
                  disabled={busy2fa}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md"
                >
                  Verify & Activate
                </button>
              </div>
            </form>
          )}

          {backupCodes && (
            <div className="p-4 bg-slate-50 border border-slate-300 space-y-2">
              <div className="text-xs font-semibold text-[#0B1F3A]">
                Single-Use Recovery Backup Codes (Store Offline)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-xs text-[#0B1F3A]">
                {backupCodes.map((code) => (
                  <div key={code} className="p-1.5 bg-white border border-slate-200 text-center">
                    {code}
                  </div>
                ))}
              </div>
            </div>
          )}

          {user.totpEnabled && (
            <form onSubmit={handleDisable2fa} className="space-y-3 pt-2">
              <p className="text-xs text-slate-600">
                Authenticator 2FA is actively protecting password sign-ins. Confirm your current password if you need to disable it:
              </p>
              <div className="flex gap-2">
                <input
                  type="password"
                  required
                  value={disable2faPassword}
                  onChange={(e) => setDisable2faPassword(e.target.value)}
                  placeholder="Current password"
                  className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
                <button
                  type="submit"
                  disabled={busy2fa}
                  className="px-3.5 py-2 text-xs font-medium border border-rose-300 text-rose-800 hover:bg-rose-50 rounded-md"
                >
                  Disable 2FA
                </button>
              </div>
            </form>
          )}
        </div>

        {/* 4. One-Time Verification Code (OTP) */}
        <div className="border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div className="flex items-center gap-2.5">
              <KeyRound className="w-5 h-5 text-[#0B1F3A]" />
              <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">
                OTP Code Verification
              </h2>
            </div>
            {stepUpVerifiedAt && (
              <span className="text-xs font-mono text-emerald-800">
                Verified {stepUpVerifiedAt}
              </span>
            )}
          </div>

          <p className="text-sm text-slate-600 leading-relaxed">
            Issue a 6-digit server-hashed One-Time Password (5-minute expiry, 5-attempt limit) to verify sensitive actions or test passwordless OTP sign-in.
          </p>

          {!stepUpChallengeId ? (
            <button
              type="button"
              disabled={busyOtp}
              onClick={handleRequestStepUpOtp}
              className="px-4 py-2 text-xs font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md"
            >
              {busyOtp ? 'Generating OTP...' : 'Request 6-Digit OTP Code'}
            </button>
          ) : (
            <form onSubmit={handleVerifyStepUpOtp} className="space-y-3">
              {stepUpPreviewCode && (
                <div className="p-3 bg-slate-50 border border-slate-300 text-xs">
                  Preview Dispatch OTP:{' '}
                  <span className="font-mono font-bold text-[#0B1F3A] tracking-widest">
                    {stepUpPreviewCode}
                  </span>
                </div>
              )}
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  pattern="\d{6}"
                  maxLength={6}
                  value={stepUpInput}
                  onChange={(e) => setStepUpInput(e.target.value)}
                  placeholder="Enter 6-digit OTP"
                  className="flex-1 px-3 py-2 text-sm font-mono tracking-widest border border-slate-300 rounded-md"
                />
                <button
                  type="submit"
                  disabled={busyOtp}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md"
                >
                  Verify OTP
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* 5. WebAuthn Passkeys */}
      <div className="border border-slate-200 bg-white p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <Fingerprint className="w-5 h-5 text-[#0B1F3A]" />
            <div>
              <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">
                Passkeys (WebAuthn / FIDO2)
              </h2>
              <p className="text-xs text-slate-500">
                Register device biometrics or hardware security keys for passwordless sign-in.
              </p>
            </div>
          </div>

          <form onSubmit={handleRegisterPasskey} className="flex flex-wrap sm:flex-nowrap gap-2">
            <input
              type="text"
              value={passkeyLabel}
              onChange={(e) => setPasskeyLabel(e.target.value)}
              placeholder="Passkey device label"
              className="px-3 py-2 text-xs border border-slate-300 rounded-md"
            />
            <button
              type="submit"
              disabled={busyPasskey}
              className="px-4 py-2 text-xs font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md whitespace-nowrap shrink-0"
            >
              {busyPasskey ? 'Registering...' : 'Register Passkey'}
            </button>
          </form>
        </div>

        {user.passkeys.length === 0 ? (
          <p className="text-sm text-slate-500">
            No passkeys registered yet. Add a device passkey above to sign in with Touch ID, Windows Hello, or a hardware key.
          </p>
        ) : (
          <div className="divide-y divide-slate-200">
            {user.passkeys.map((pk) => (
              <div key={pk.id} className="py-3.5 flex items-center justify-between gap-4 text-sm">
                <div>
                  <div className="font-medium text-[#0B1F3A]">{pk.label}</div>
                  <div className="text-xs text-slate-500 font-mono mt-0.5">
                    {pk.deviceType} · {pk.backedUp ? 'Synced' : 'Device-bound'} · Added{' '}
                    {new Date(pk.createdAt).toLocaleDateString()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeletePasskey(pk.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-rose-800 border border-rose-200 hover:bg-rose-50 rounded"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Revoke
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Active Sessions & Security Audit Log */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <h2 className="font-serif text-xl font-semibold text-[#0B1F3A]">
              Active Sessions ({user.activeSessions.length})
            </h2>
            {user.activeSessions.length > 1 && (
              <button
                type="button"
                onClick={handleRevokeOtherSessions}
                className="text-xs font-medium text-[#0B1F3A] hover:underline"
              >
                Sign out other devices
              </button>
            )}
          </div>

          <div className="divide-y divide-slate-200 text-xs">
            {user.activeSessions.map((sess) => (
              <div key={sess.id} className="py-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-[#0B1F3A]">
                    Method: {sess.authMethod}
                    {sess.isCurrent ? ' (Current Browser)' : ''}
                  </div>
                  <div className="text-slate-500 font-mono mt-0.5">
                    MFA Verified: {sess.mfaVerified ? 'Yes' : 'No'} · Started{' '}
                    {new Date(sess.createdAt).toLocaleString()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
            <ShieldCheck className="w-4 h-4 text-[#0B1F3A]" />
            <h2 className="font-serif text-xl font-semibold text-[#0B1F3A]">
              Personal Security Audit Log
            </h2>
          </div>

          <div className="divide-y divide-slate-200 text-xs max-h-64 overflow-y-auto">
            {user.securityEvents.map((ev) => (
              <div key={ev.id} className="py-2.5 flex items-start justify-between gap-3">
                <div>
                  <div className="font-semibold text-[#0B1F3A]">{ev.eventType}</div>
                  <div className="text-slate-600">{ev.detail}</div>
                </div>
                <span className="font-mono tabular-nums text-slate-500 shrink-0">
                  {new Date(ev.createdAt).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
