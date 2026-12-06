import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  OAuthProvider,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

function getFirebaseClientAuth() {
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  return getAuth(app);
}

export async function signInWithFirebaseProvider(
  provider: 'google' | 'apple'
): Promise<{ idToken: string; displayName?: string }> {
  const auth = getFirebaseClientAuth();
  const authProvider =
    provider === 'google'
      ? (() => {
          const gp = new GoogleAuthProvider();
          gp.addScope('email');
          gp.addScope('profile');
          gp.setCustomParameters({ prompt: 'select_account' });
          return gp;
        })()
      : (() => {
          const ap = new OAuthProvider('apple.com');
          ap.addScope('email');
          ap.addScope('name');
          return ap;
        })();

  const credential = await signInWithPopup(auth, authProvider);
  const idToken = await credential.user.getIdToken();
  const displayName = credential.user.displayName || undefined;
  return { idToken, displayName };
}

export async function signOutFirebaseClient(): Promise<void> {
  try {
    const auth = getFirebaseClientAuth();
    if (auth.currentUser) {
      await signOut(auth);
    }
  } catch {
    // Ignore Firebase sign-out cleanup errors
  }
}
