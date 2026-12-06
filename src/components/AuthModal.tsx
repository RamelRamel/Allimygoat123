import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Fingerprint,
  KeyRound,
  Lock,
  MailCheck,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { type AuthModalTab, useAuth } from '../context/AuthContext';
import { signInWithFirebaseProvider } from '../lib/firebaseAuth';
import type { UserRole } from '../types/civic';
import { CaptchaField } from './CaptchaField';

interface OAuthStatusMeta {
  google: { configured: boolean; mode: 'direct' | 'firebase' | 'unconfigured'; callbackUrl: string };
  apple: { configured: boolean; mode: 'direct' | 'firebase' | 'unconfigured'; callbackUrl: string };
  projectId: string | null;
  firebaseSettingsUrl: string | null;
  firebaseProvidersUrl: string | null;
  firebaseCallbackUrl: string | null;
}

interface OAuthSetupInfo {
  provider: 'google' | 'apple';
  title: string;
  callbackUrl: string;
  requiredEnvVars: string[];
  firebaseSettingsUrl?: string;
  firebaseProvidersUrl?: string;
  domainToAuthorize?: string;
  message: string;
}

export function AuthModal() {
  const {
    authModalOpen,
    authModalTab,
    closeAuthModal,
    loginWithPassword,
    complete2faLogin,
    requestRegistrationVerification,
    resendRegistrationVerification,
    verifyRegistrationEmail,
    completeOAuthExchange,
    completeFirebaseOAuth,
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

  // Email verification step state for registration
  const [regVerificationId, setRegVerificationId] = useState<string | null>(null);
  const [regMaskedEmail, setRegMaskedEmail] = useState<string | null>(null);
  const [regPreviewCode, setRegPreviewCode] = useState<string | null>(null);
  const [regVerificationCode, setRegVerificationCode] = useState('');

  // Quick OAuth state
  const [oauthStatus, setOauthStatus] = useState<OAuthStatusMeta | null>(null);
  const [oauthSetupInfo, setOauthSetupInfo] = useState<OAuthSetupInfo | null>(null);
  const [oauthBusyProvider, setOauthBusyProvider] = useState<'google' | 'apple' | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);
  const popupPollRef = useRef<number | null>(null);

  // CAPTCHA state
  const [captchaId, setCaptchaId] = useState('');
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [captchaRefreshSignal, setCaptchaRefreshSignal] = useState(0);

  // OTP state
  const [otpChallengeId, setOtpChallengeId] = useState<string | null>(null);
  const [otpPreviewCode, setOtpPreviewCode] = useState<string | null>(null);
  const [otpInputCode, setOtpInputCode] = useState('');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const clearPopupPoll = () => {
    if (popupPollRef.current !== null) {
      window.clearInterval(popupPollRef.current);
      popupPollRef.current = null;
    }
  };

  const resetCaptcha = () => {
    setCaptchaAnswer('');
    setCaptchaRefreshSignal((n) => n + 1);
  };

  useEffect(() => {
    if (authModalOpen) {
      setTab(authModalTab);
      setErrorMsg(null);
      setMfaChallengeToken(null);
      setTotpCode('');
      setRegVerificationId(null);
      setRegMaskedEmail(null);
      setRegPreviewCode(null);
      setRegVerificationCode('');
      setOauthSetupInfo(null);
      setOauthBusyProvider(null);
      setCopiedDomain(false);
      clearPopupPoll();
      setCaptchaAnswer('');
      setCaptchaRefreshSignal((n) => n + 1);
      setOtpChallengeId(null);
      setOtpPreviewCode(null);
      setOtpInputCode('');

      fetch('/api/auth/oauth/status')
        .then((r) => (r.ok ? r.json() : null))
        .then((data: OAuthStatusMeta | null) => {
          if (data) setOauthStatus(data);
        })
        .catch(() => {});
    } else {
      clearPopupPoll();
    }
    return () => clearPopupPoll();
  }, [authModalOpen, authModalTab]);

  useEffect(() => {
    if (!authModalOpen) return;

    const handleOAuthMessage = async (event: MessageEvent) => {
      const origin = event.origin;
      if (
        origin !== window.location.origin &&
        !origin.endsWith('.run.app') &&
        !origin.includes('localhost')
      ) {
        return;
      }

      if (event.data?.type === 'KYR_OAUTH_SUCCESS' && typeof event.data.exchangeCode === 'string') {
        clearPopupPoll();
        setBusy(true);
        setOauthBusyProvider(null);
        setErrorMsg(null);
        try {
          await completeOAuthExchange(event.data.exchangeCode);
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to complete quick login.');
        } finally {
          setBusy(false);
        }
      } else if (event.data?.type === 'KYR_OAUTH_ERROR') {
        clearPopupPoll();
        setOauthBusyProvider(null);
        setBusy(false);
        setErrorMsg(
          typeof event.data.error === 'string'
            ? event.data.error
            : 'Quick login was cancelled or failed.'
        );
      }
    };

    window.addEventListener('message', handleOAuthMessage);
    return () => window.removeEventListener('message', handleOAuthMessage);
  }, [authModalOpen, completeOAuthExchange]);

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
      const res = await loginWithPassword(email, password, captchaId, captchaAnswer);
      if (res.mfaRequired && res.mfaChallengeToken) {
        setMfaChallengeToken(res.mfaChallengeToken);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sign in failed.');
      resetCaptcha();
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

  const handleQuickOAuth = async (provider: 'google' | 'apple') => {
    setErrorMsg(null);
    setOauthSetupInfo(null);
    setCopiedDomain(false);
    setOauthBusyProvider(provider);
    clearPopupPoll();

    let serverMeta: {
      configured?: boolean;
      mode?: 'direct' | 'firebase';
      url?: string;
      callbackUrl?: string;
      directCallbackUrl?: string;
      firebaseCallbackUrl?: string;
      firebaseProvidersUrl?: string;
      firebaseSettingsUrl?: string;
      requiredEnvVars?: string[];
      error?: string;
    } = {
      mode: oauthStatus?.[provider]?.mode === 'firebase' ? 'firebase' : undefined,
      callbackUrl: oauthStatus?.[provider]?.callbackUrl,
      firebaseCallbackUrl: oauthStatus?.firebaseCallbackUrl || undefined,
      firebaseProvidersUrl: oauthStatus?.firebaseProvidersUrl || undefined,
      firebaseSettingsUrl: oauthStatus?.firebaseSettingsUrl || undefined,
    };

    try {
      // Launch Firebase popup immediately inside click gesture when mode is already known
      if (oauthStatus?.[provider]?.mode === 'firebase') {
        const { idToken, displayName: providerName } = await signInWithFirebaseProvider(provider);
        await completeFirebaseOAuth(idToken, provider, role, providerName);
        setOauthBusyProvider(null);
        return;
      }

      const res = await fetch(
        `/api/auth/oauth/${provider}/url?role=${encodeURIComponent(role)}`
      );
      serverMeta = await res.json();

      if (serverMeta.configured === false) {
        setOauthBusyProvider(null);
        setOauthSetupInfo({
          provider,
          title: `${provider === 'google' ? 'Google' : 'Apple'} OAuth Setup Required`,
          callbackUrl: serverMeta.callbackUrl || '',
          requiredEnvVars: Array.isArray(serverMeta.requiredEnvVars)
            ? serverMeta.requiredEnvVars
            : [],
          message:
            serverMeta.error ||
            `${provider === 'google' ? 'Google' : 'Apple'} quick login requires OAuth configuration.`,
        });
        return;
      }

      if (serverMeta.mode === 'firebase') {
        const { idToken, displayName: providerName } = await signInWithFirebaseProvider(provider);
        await completeFirebaseOAuth(idToken, provider, role, providerName);
        setOauthBusyProvider(null);
        return;
      }

      if (!res.ok || !serverMeta.url) {
        throw new Error(serverMeta.error || `Unable to start ${provider} sign-in.`);
      }

      const popup = window.open(
        serverMeta.url,
        'kyr_oauth_popup',
        'width=520,height=680,menubar=no,toolbar=no,status=no'
      );
      if (!popup) {
        setOauthBusyProvider(null);
        setErrorMsg(
          'Pop-up window was blocked by your browser. Please allow pop-ups for this site and try again.'
        );
        return;
      }

      popupPollRef.current = window.setInterval(() => {
        if (popup.closed) {
          clearPopupPoll();
          setOauthBusyProvider((current) => (current === provider ? null : current));
        }
      }, 400);
    } catch (err) {
      setOauthBusyProvider(null);
      const code = (err as { code?: string } | null)?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMsg('Sign-in pop-up was closed before completion.');
        return;
      }
      if (code === 'auth/popup-blocked') {
        setErrorMsg(
          'Pop-up window was blocked by your browser. Please allow pop-ups for this site and try again.'
        );
        return;
      }
      if (code === 'auth/unauthorized-domain') {
        const host = window.location.hostname;
        const suggestedDomain = host.endsWith('.scf.usercontent.goog')
          ? 'scf.usercontent.goog'
          : host;
        setOauthSetupInfo({
          provider,
          title: 'Authorize Preview Domain in Firebase',
          domainToAuthorize: suggestedDomain,
          firebaseSettingsUrl:
            serverMeta.firebaseSettingsUrl || oauthStatus?.firebaseSettingsUrl || undefined,
          callbackUrl:
            oauthStatus?.[provider]?.callbackUrl ||
            serverMeta.directCallbackUrl ||
            serverMeta.callbackUrl ||
            '',
          requiredEnvVars:
            provider === 'apple'
              ? ['APPLE_CLIENT_ID']
              : ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
          message: `This preview frame runs on "${host}", which is not yet in your Firebase Authentication Authorized Domains list. Copy "${suggestedDomain}" and add it under Firebase Authentication -> Settings -> Authorized domains (or set direct OAuth secrets in AI Studio Settings -> Secrets).`,
        });
        return;
      }
      if (code === 'auth/operation-not-allowed') {
        setOauthSetupInfo({
          provider,
          title: `${provider === 'google' ? 'Google' : 'Apple'} Sign-In Setup Required`,
          callbackUrl:
            oauthStatus?.firebaseCallbackUrl ||
            serverMeta.firebaseCallbackUrl ||
            serverMeta.directCallbackUrl ||
            '',
          requiredEnvVars:
            provider === 'apple'
              ? ['APPLE_CLIENT_ID']
              : ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
          firebaseProvidersUrl:
            oauthStatus?.firebaseProvidersUrl || serverMeta.firebaseProvidersUrl,
          message:
            provider === 'apple'
              ? 'Apple Sign-In is not enabled in this Firebase project yet. Enable Apple under Firebase Authentication Providers (using your Apple Developer Services ID) or set APPLE_CLIENT_ID in Settings -> Secrets.'
              : 'Google Sign-In is not enabled in Firebase Authentication Providers yet.',
        });
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start quick login.');
    }
  };

  const handleRequestRegistrationVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setOauthSetupInfo(null);
    setBusy(true);
    try {
      const data = await requestRegistrationVerification(
        email,
        password,
        displayName,
        role,
        captchaId,
        captchaAnswer
      );
      setRegVerificationId(data.verificationId);
      setRegMaskedEmail(data.maskedEmail);
      setRegPreviewCode(data.previewDispatchCode);
      setRegVerificationCode('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to send email verification code.'
      );
      resetCaptcha();
    } finally {
      setBusy(false);
    }
  };

  const handleResendRegistrationVerification = async () => {
    if (!regVerificationId) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const data = await resendRegistrationVerification(regVerificationId);
      setRegMaskedEmail(data.maskedEmail);
      setRegPreviewCode(data.previewDispatchCode);
      setRegVerificationCode('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to resend verification code.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyRegistrationEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regVerificationId) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      await verifyRegistrationEmail(regVerificationId, regVerificationCode);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Email verification failed.');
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
        body: JSON.stringify({ email, purpose: 'login', captchaId, captchaAnswer }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not issue OTP code.');
      setOtpChallengeId(data.challengeId);
      setOtpPreviewCode(data.previewDispatchCode);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'OTP request failed.');
      resetCaptcha();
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
      <div className="bg-white border border-slate-300 w-full max-w-lg shadow-xl max-h-[92vh] overflow-y-auto">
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
                  { id: 'signin', label: 'Login' },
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
                    setOauthSetupInfo(null);
                    resetCaptcha();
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

          {oauthSetupInfo && (
            <div className="p-3.5 bg-slate-50 border border-slate-300 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#0B1F3A]">{oauthSetupInfo.title}</span>
                <button
                  type="button"
                  onClick={() => setOauthSetupInfo(null)}
                  className="text-slate-500 hover:text-[#0B1F3A] text-[11px]"
                >
                  Dismiss
                </button>
              </div>
              <p className="text-slate-700 leading-relaxed">{oauthSetupInfo.message}</p>

              {oauthSetupInfo.domainToAuthorize && (
                <div className="flex items-center justify-between gap-2 p-2 bg-white border border-slate-300 rounded">
                  <span className="font-mono text-[11px] font-semibold text-[#0B1F3A] break-all">
                    {oauthSetupInfo.domainToAuthorize}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(oauthSetupInfo.domainToAuthorize || '');
                      setCopiedDomain(true);
                      setTimeout(() => setCopiedDomain(false), 2000);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-[#0B1F3A] text-white rounded whitespace-nowrap shrink-0"
                  >
                    {copiedDomain ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedDomain ? 'Copied' : 'Copy Domain'}
                  </button>
                </div>
              )}

              {oauthSetupInfo.firebaseSettingsUrl && (
                <p className="text-slate-600">
                  <a
                    href={oauthSetupInfo.firebaseSettingsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[#0B1F3A] underline"
                  >
                    Open Firebase Authorized Domains Settings
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </p>
              )}

              {oauthSetupInfo.firebaseProvidersUrl && (
                <p className="text-slate-600">
                  <a
                    href={oauthSetupInfo.firebaseProvidersUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[#0B1F3A] underline"
                  >
                    Open Firebase Authentication Providers
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </p>
              )}

              {oauthSetupInfo.requiredEnvVars.length > 0 && (
                <p className="text-slate-600">
                  Direct Secrets Option:{' '}
                  <span className="font-mono font-medium text-[#0B1F3A]">
                    {oauthSetupInfo.requiredEnvVars.join(', ')}
                  </span>
                </p>
              )}
              {oauthSetupInfo.callbackUrl && (
                <p className="text-slate-600 break-all">
                  Callback / Redirect URI:{' '}
                  <span className="font-mono text-[11px] text-[#0B1F3A]">
                    {oauthSetupInfo.callbackUrl}
                  </span>
                </p>
              )}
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

              <CaptchaField
                value={captchaAnswer}
                onChange={setCaptchaAnswer}
                onChallengeChange={setCaptchaId}
                refreshSignal={captchaRefreshSignal}
                disabled={busy}
              />

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md disabled:opacity-50"
              >
                <Lock className="w-4 h-4" />
                {busy ? 'Signing In...' : 'Sign In with Password'}
              </button>

              <div className="relative flex items-center py-1">
                <div className="grow border-t border-slate-200" />
                <span className="shrink-0 px-3 text-[11px] uppercase tracking-wider text-slate-500">
                  or quick sign in
                </span>
                <div className="grow border-t border-slate-200" />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={busy || oauthBusyProvider !== null}
                  onClick={() => handleQuickOAuth('google')}
                  className="inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold text-[#0B1F3A] bg-white border border-slate-300 hover:border-[#0B1F3A] hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  {oauthBusyProvider === 'google' ? 'Connecting...' : 'Continue with Google'}
                </button>

                <button
                  type="button"
                  disabled={busy || oauthBusyProvider !== null}
                  onClick={() => handleQuickOAuth('apple')}
                  className="inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#14335D] border border-[#0B1F3A] rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
                  </svg>
                  {oauthBusyProvider === 'apple' ? 'Connecting...' : 'Continue with Apple'}
                </button>
              </div>
            </form>
          ) : tab === 'register' ? (
            <div className="space-y-4">
              {/* Quick Login with Google & Apple */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                  <span>Quick Login</span>
                  <span className="text-slate-400 font-normal normal-case tracking-normal">
                    Verified provider sign-in
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={busy || oauthBusyProvider !== null}
                    onClick={() => handleQuickOAuth('google')}
                    className="inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold text-[#0B1F3A] bg-white border border-slate-300 hover:border-[#0B1F3A] hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                      />
                    </svg>
                    {oauthBusyProvider === 'google' ? 'Connecting...' : 'Continue with Google'}
                  </button>

                  <button
                    type="button"
                    disabled={busy || oauthBusyProvider !== null}
                    onClick={() => handleQuickOAuth('apple')}
                    className="inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#14335D] border border-[#0B1F3A] rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
                    </svg>
                    {oauthBusyProvider === 'apple' ? 'Connecting...' : 'Continue with Apple'}
                  </button>
                </div>
              </div>

              <div className="relative flex items-center py-1">
                <div className="grow border-t border-slate-200" />
                <span className="shrink-0 px-3 text-[11px] uppercase tracking-wider text-slate-500">
                  or register with verified email
                </span>
                <div className="grow border-t border-slate-200" />
              </div>

              {!regVerificationId ? (
                <form onSubmit={handleRequestRegistrationVerification} className="space-y-4">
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

                  <CaptchaField
                    value={captchaAnswer}
                    onChange={setCaptchaAnswer}
                    onChallengeChange={setCaptchaId}
                    refreshSignal={captchaRefreshSignal}
                    disabled={busy}
                  />

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md disabled:opacity-50"
                  >
                    <MailCheck className="w-4 h-4" />
                    {busy ? 'Sending Verification Code...' : 'Send Verification Code & Continue'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyRegistrationEmail} className="space-y-4">
                  <div className="flex items-start gap-3 p-3.5 bg-slate-50 border border-slate-200 text-xs text-slate-700">
                    <MailCheck className="w-4 h-4 text-[#0B1F3A] shrink-0 mt-0.5" />
                    <span>
                      We sent a 6-digit verification code to{' '}
                      <strong className="text-[#0B1F3A]">{regMaskedEmail || email}</strong>. Your
                      account will be created as soon as your email is verified.
                    </span>
                  </div>

                  {regPreviewCode && (
                    <div className="p-3.5 bg-slate-50 border border-slate-300 text-xs space-y-1">
                      <div className="font-semibold text-[#0B1F3A]">
                        Email Verification Dispatch (Preview Sandbox)
                      </div>
                      <p className="text-slate-600">
                        Your 6-digit email verification code is:{' '}
                        <span className="font-mono font-bold text-base text-[#0B1F3A] tracking-widest">
                          {regPreviewCode}
                        </span>
                      </p>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Enter 6-Digit Email Verification Code
                    </label>
                    <input
                      type="text"
                      required
                      pattern="\d{6}"
                      maxLength={6}
                      value={regVerificationCode}
                      onChange={(e) => setRegVerificationCode(e.target.value)}
                      placeholder="000000"
                      className="w-full px-3.5 py-2.5 text-sm font-mono tracking-widest border border-slate-300 rounded-md"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={() => {
                          setRegVerificationId(null);
                          setRegPreviewCode(null);
                          setRegVerificationCode('');
                          setErrorMsg(null);
                          resetCaptcha();
                        }}
                        className="text-xs text-slate-600 hover:text-[#0B1F3A] whitespace-nowrap"
                      >
                        Back / Edit Details
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleResendRegistrationVerification()}
                        className="text-xs font-medium text-[#0B1F3A] hover:underline whitespace-nowrap disabled:opacity-50"
                      >
                        Resend Code
                      </button>
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#14335D] rounded-md disabled:opacity-50 whitespace-nowrap"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      {busy ? 'Verifying...' : 'Verify Email & Create Account'}
                    </button>
                  </div>
                </form>
              )}
            </div>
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
                  <CaptchaField
                    value={captchaAnswer}
                    onChange={setCaptchaAnswer}
                    onChallengeChange={setCaptchaId}
                    refreshSignal={captchaRefreshSignal}
                    disabled={busy}
                  />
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
