import React, { createContext, useCallback, useContext, useState } from 'react';
import { startAuthentication } from '@simplewebauthn/browser';
import { signOutFirebaseClient } from '../lib/firebaseAuth';
import type { UserProfileView, UserRole } from '../types/civic';

export type AuthModalTab = 'signin' | 'register' | 'otp' | 'passkey';

interface AuthContextValue {
  token: string | null;
  user: UserProfileView | null;
  isAuthenticated: boolean;
  authModalOpen: boolean;
  authModalTab: AuthModalTab;
  openAuthModal: (tab?: AuthModalTab) => void;
  closeAuthModal: () => void;
  apiFetch: <T = unknown>(url: string, init?: RequestInit) => Promise<T>;
  loginWithPassword: (
    email: string,
    password: string,
    captchaId: string,
    captchaAnswer: string
  ) => Promise<{ mfaRequired: boolean; mfaChallengeToken?: string }>;
  complete2faLogin: (mfaChallengeToken: string, code: string) => Promise<void>;
  requestRegistrationVerification: (
    email: string,
    password: string,
    displayName: string,
    role: UserRole,
    captchaId: string,
    captchaAnswer: string
  ) => Promise<{
    verificationId: string;
    maskedEmail: string;
    expiresInSeconds: number;
    previewDispatchCode: string;
  }>;
  resendRegistrationVerification: (verificationId: string) => Promise<{
    verificationId: string;
    maskedEmail: string;
    expiresInSeconds: number;
    previewDispatchCode: string;
  }>;
  verifyRegistrationEmail: (verificationId: string, code: string) => Promise<void>;
  completeOAuthExchange: (exchangeCode: string) => Promise<void>;
  completeFirebaseOAuth: (
    idToken: string,
    provider: 'google' | 'apple',
    role: UserRole,
    displayName?: string
  ) => Promise<void>;
  loginWithOtp: (challengeId: string, code: string) => Promise<void>;
  loginWithPasskey: (email?: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  setUserProfile: (user: UserProfileView) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // Token kept strictly in React memory (never persisted in localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfileView | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<AuthModalTab>('signin');

  const openAuthModal = useCallback((tab: AuthModalTab = 'signin') => {
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const apiFetch = useCallback(
    async <T = unknown,>(url: string, init: RequestInit = {}): Promise<T> => {
      const headers = new Headers(init.headers);
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      const res = await fetch(url, { ...init, headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      return data as T;
    },
    [token]
  );

  const loginWithPassword = useCallback(
    async (email: string, password: string, captchaId: string, captchaAnswer: string) => {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, captchaId, captchaAnswer }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Sign in failed.');
      }
      if (data.mfaRequired) {
        return { mfaRequired: true, mfaChallengeToken: data.mfaChallengeToken as string };
      }
      setToken(data.token);
      setUser(data.user);
      setAuthModalOpen(false);
      return { mfaRequired: false };
    },
    []
  );

  const complete2faLogin = useCallback(async (mfaChallengeToken: string, code: string) => {
    const res = await fetch('/api/auth/login/2fa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mfaChallengeToken, code }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || '2FA verification failed.');
    }
    setToken(data.token);
    setUser(data.user);
    setAuthModalOpen(false);
  }, []);

  const requestRegistrationVerification = useCallback(
    async (
      email: string,
      password: string,
      displayName: string,
      role: UserRole,
      captchaId: string,
      captchaAnswer: string
    ) => {
      const res = await fetch('/api/auth/register/request-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, displayName, role, captchaId, captchaAnswer }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to send email verification code.');
      }
      return data as {
        verificationId: string;
        maskedEmail: string;
        expiresInSeconds: number;
        previewDispatchCode: string;
      };
    },
    []
  );

  const resendRegistrationVerification = useCallback(async (verificationId: string) => {
    const res = await fetch('/api/auth/register/resend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ verificationId }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Unable to resend verification code.');
    }
    return data as {
      verificationId: string;
      maskedEmail: string;
      expiresInSeconds: number;
      previewDispatchCode: string;
    };
  }, []);

  const verifyRegistrationEmail = useCallback(
    async (verificationId: string, code: string) => {
      const res = await fetch('/api/auth/register/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verificationId, code }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Email verification failed.');
      }
      setToken(data.token);
      setUser(data.user);
      setAuthModalOpen(false);
    },
    []
  );

  const completeOAuthExchange = useCallback(async (exchangeCode: string) => {
    const res = await fetch('/api/auth/oauth/exchange', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ exchangeCode }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'OAuth sign-in exchange failed.');
    }
    setToken(data.token);
    setUser(data.user);
    setAuthModalOpen(false);
  }, []);

  const completeFirebaseOAuth = useCallback(
    async (
      idToken: string,
      provider: 'google' | 'apple',
      role: UserRole,
      displayName?: string
    ) => {
      const res = await fetch('/api/auth/oauth/firebase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken, provider, role, displayName }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Quick sign-in verification failed.');
      }
      setToken(data.token);
      setUser(data.user);
      setAuthModalOpen(false);
    },
    []
  );

  const loginWithOtp = useCallback(async (challengeId: string, code: string) => {
    const res = await fetch('/api/auth/otp/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeId, code }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'OTP verification failed.');
    }
    setToken(data.token);
    setUser(data.user);
    setAuthModalOpen(false);
  }, []);

  const loginWithPasskey = useCallback(async (email?: string) => {
    const optRes = await fetch('/api/auth/passkey/login/options', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const options = await optRes.json();
    if (!optRes.ok) {
      throw new Error(options.error || 'Unable to start passkey authentication.');
    }
    const assertion = await startAuthentication({ optionsJSON: options });
    const verifyRes = await fetch('/api/auth/passkey/login/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ response: assertion }),
    });
    const verifyData = await verifyRes.json();
    if (!verifyRes.ok) {
      throw new Error(verifyData.error || 'Passkey verification failed.');
    }
    setToken(verifyData.token);
    setUser(verifyData.user);
    setAuthModalOpen(false);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!token) return;
    const data = await apiFetch<{ user: UserProfileView }>('/api/auth/me');
    setUser(data.user);
  }, [apiFetch, token]);

  const logout = useCallback(async () => {
    if (token) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    await signOutFirebaseClient();
    setToken(null);
    setUser(null);
  }, [token]);

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        isAuthenticated: Boolean(token && user),
        authModalOpen,
        authModalTab,
        openAuthModal,
        closeAuthModal,
        apiFetch,
        loginWithPassword,
        complete2faLogin,
        requestRegistrationVerification,
        resendRegistrationVerification,
        verifyRegistrationEmail,
        completeOAuthExchange,
        completeFirebaseOAuth,
        loginWithOtp,
        loginWithPasskey,
        refreshProfile,
        setUserProfile: setUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
