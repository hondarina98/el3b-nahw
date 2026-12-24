/**
 * Firebase Auth only. Firestore is not used as a data store anymore: MongoDB
 * behind the Express API is the single source of truth for profiles, matches,
 * leaderboard and classrooms.
 */

import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export interface GoogleIdentity {
  uid: string;
  email: string;
  name: string;
  idToken: string;
  picture?: string;
}

/**
 * Opens the official Google popup and returns a Firebase ID token that the
 * backend verifies with Google before creating a session. There is no fake
 * fallback: if the popup is blocked, the user sees a clear error.
 */
export async function signInWithGoogle(): Promise<GoogleIdentity> {
  const result = await signInWithPopup(auth, googleProvider);
  const user = result.user;
  const idToken = await user.getIdToken();
  return {
    uid: user.uid,
    email: user.email || '',
    name: user.displayName || '',
    idToken,
    picture: user.photoURL || undefined,
  };
}

export async function logoutFirebase(): Promise<void> {
  try {
    await signOut(auth);
  } catch {
    // ignore
  }
}
