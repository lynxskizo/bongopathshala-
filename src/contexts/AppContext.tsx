import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  OAuthCredential,
  User,
  createUserWithEmailAndPassword,
  deleteUser,
  getAdditionalUserInfo,
  linkWithCredential,
  linkWithPopup,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  unlink,
  updatePassword,
  updateProfile,
} from 'firebase/auth';
import { FirebaseError } from 'firebase/app';
import { doc, getDoc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { auth, BOOTSTRAP_ADMIN_EMAIL, db, formatFirebaseError, googleProvider, handleFirestoreError, OperationType, testConnection } from '../services/firebase';
import { ColorMode, Language, ThemeId, UserProfile } from '../types';
import { TRANSLATIONS } from '../localization/translations';
import {
  getApiBaseUrl,
  isNativeAndroidApp,
  nativeGoogleAuth,
  resolveApiUrl,
  type GoogleAuthCallbackPayload,
} from '../utils/nativeBridge';

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function generateRandomBase64Url(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

async function computePkceChallenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return toBase64Url(new Uint8Array(digest));
}

export interface ConnectedProviderDetail {
  providerId: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

interface AppContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (typeof TRANSLATIONS)['bn'];
  themeId: ThemeId;
  colorMode: ColorMode;
  setThemeId: (id: ThemeId) => void;
  setColorMode: (mode: ColorMode) => void;
  toggleColorMode: () => void;
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  linkedProviders: string[];
  providerDetails: ConnectedProviderDetail[];
  emailVerified: boolean;
  needsPasswordSetup: boolean;
  dismissPasswordSetup: () => void;
  pendingGoogleLinkEmail: string | null;
  clearPendingGoogleLink: () => void;
  isAdmin: boolean;
  isTeacher: boolean;
  isModerator: boolean;
  authError: string | null;
  clearAuthError: () => void;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (fullName: string, email: string, password: string) => Promise<void>;
  sendResetEmail: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  linkGoogleAccount: () => Promise<void>;
  linkEmailAccount: (email: string, password: string) => Promise<void>;
  unlinkAccountProvider: (providerId: 'google.com' | 'password') => Promise<void>;
  changeAccountPassword: (newPassword: string, currentPassword?: string) => Promise<void>;
  reauthenticateWithGoogle: () => Promise<void>;
  reauthenticateWithEmailPassword: (password: string) => Promise<void>;
  logout: () => Promise<void>;
  saveProfile: (updates: Partial<UserProfile>) => Promise<void>;
  deleteAccount: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  toast: { message: string; type: 'info' | 'success' | 'error' } | null;
  showToast: (message: string, type?: 'info' | 'success' | 'error') => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const THEME_STORAGE_KEY = 'bp_theme_id';
const MODE_STORAGE_KEY = 'bp_color_mode';
const LANG_STORAGE_KEY = 'bp_lang';

function readStored<T extends string>(key: string, allowed: T[], fallback: T): T {
  try {
    const val = localStorage.getItem(key) as T | null;
    if (val && allowed.includes(val)) return val;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

function writeStored(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore storage errors
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(() => readStored(LANG_STORAGE_KEY, ['bn', 'en'], 'bn'));
  const [themeId, setThemeIdState] = useState<ThemeId>(() =>
    readStored(THEME_STORAGE_KEY, ['bw', 'ocean', 'orange', 'green-red'], 'bw')
  );
  const [colorMode, setColorModeState] = useState<ColorMode>(() =>
    readStored(MODE_STORAGE_KEY, ['light', 'dark'], 'light')
  );

  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [linkedProviders, setLinkedProviders] = useState<string[]>([]);
  const [providerDetails, setProviderDetails] = useState<ConnectedProviderDetail[]>([]);
  const [emailVerified, setEmailVerified] = useState(false);
  const [needsPasswordSetup, setNeedsPasswordSetup] = useState(false);
  const [pendingGoogleLinkEmail, setPendingGoogleLinkEmail] = useState<string | null>(null);
  const pendingGoogleCredRef = useRef<OAuthCredential | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'info' | 'success' | 'error' } | null>(null);

  const dismissPasswordSetup = useCallback(() => {
    setNeedsPasswordSetup(false);
  }, []);

  const clearPendingGoogleLink = useCallback(() => {
    pendingGoogleCredRef.current = null;
    setPendingGoogleLinkEmail(null);
  }, []);

  const syncAuthProviderState = useCallback((firebaseUser: User | null) => {
    if (!firebaseUser) {
      setLinkedProviders([]);
      setProviderDetails([]);
      setEmailVerified(false);
      setNeedsPasswordSetup(false);
      return;
    }
    const details: ConnectedProviderDetail[] = firebaseUser.providerData.map((p) => ({
      providerId: p.providerId,
      email: p.email,
      displayName: p.displayName,
      photoURL: p.photoURL,
    }));
    const ids = Array.from(new Set(details.map((d) => d.providerId)));
    setProviderDetails(details);
    setLinkedProviders(ids);
    setEmailVerified(Boolean(firebaseUser.emailVerified));
    if (ids.includes('password')) {
      setNeedsPasswordSetup(false);
    }
  }, []);

  // Refs prevent onAuthStateChanged from re-subscribing or reverting active language/theme changes
  const langRef = useRef(lang);
  const themeRef = useRef(themeId);
  const modeRef = useRef(colorMode);
  const userRef = useRef<User | null>(null);
  const hasHydratedRef = useRef(false);

  langRef.current = lang;
  themeRef.current = themeId;
  modeRef.current = colorMode;
  userRef.current = user;

  const showToast = useCallback((message: string, type: 'info' | 'success' | 'error' = 'info') => {
    setToast({ message, type });
    window.setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 3600);
  }, []);

  // Sync theme, dark mode, and language attributes on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', themeId);
    root.setAttribute('data-lang', lang);
    root.setAttribute('lang', lang);
    if (colorMode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      const colorMap: Record<ThemeId, string> = {
        bw: colorMode === 'dark' ? '#0b0c10' : '#eef0f4',
        ocean: colorMode === 'dark' ? '#07101c' : '#0071e3',
        orange: colorMode === 'dark' ? '#120b07' : '#ea580c',
        'green-red': colorMode === 'dark' ? '#06120d' : '#006a4e',
      };
      metaTheme.setAttribute('content', colorMap[themeId]);
    }
  }, [themeId, colorMode, lang]);

  const persistPreferenceToCloud = useCallback((updates: Partial<UserProfile>) => {
    const currentUser = userRef.current;
    if (!currentUser) return;
    setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
    const now = new Date().toISOString();
    void updateDoc(doc(db, 'users', currentUser.uid), {
      ...updates,
      updatedAt: now,
    }).catch(() => {
      // Keep local choice active even if offline or email unverified
    });
  }, []);

  const setLang = useCallback(
    (next: Language) => {
      setLangState(next);
      writeStored(LANG_STORAGE_KEY, next);
      persistPreferenceToCloud({ preferredLanguage: next });
    },
    [persistPreferenceToCloud]
  );

  const setThemeId = useCallback(
    (next: ThemeId) => {
      setThemeIdState(next);
      writeStored(THEME_STORAGE_KEY, next);
      persistPreferenceToCloud({ themeId: next });
    },
    [persistPreferenceToCloud]
  );

  const setColorMode = useCallback(
    (next: ColorMode) => {
      setColorModeState(next);
      writeStored(MODE_STORAGE_KEY, next);
      persistPreferenceToCloud({ colorMode: next });
    },
    [persistPreferenceToCloud]
  );

  const toggleColorMode = useCallback(() => {
    setColorMode(modeRef.current === 'dark' ? 'light' : 'dark');
  }, [setColorMode]);

  const hydrateUserProfile = useCallback(async (firebaseUser: User, applySavedPrefs: boolean) => {
    const userRefDoc = doc(db, 'users', firebaseUser.uid);
    try {
      const snap = await getDoc(userRefDoc);
      if (snap.exists()) {
        const data = snap.data() as UserProfile;
        setProfile(data);
        if (applySavedPrefs) {
          // Only apply Firestore preferences on initial session load if user has no explicit local override
          const hasLocalLang = (() => {
            try { return Boolean(localStorage.getItem(LANG_STORAGE_KEY)); } catch { return false; }
          })();
          if (!hasLocalLang && (data.preferredLanguage === 'bn' || data.preferredLanguage === 'en')) {
            setLangState(data.preferredLanguage);
            writeStored(LANG_STORAGE_KEY, data.preferredLanguage);
          }
          if (data.themeId) {
            setThemeIdState(data.themeId);
            writeStored(THEME_STORAGE_KEY, data.themeId);
          }
          if (data.colorMode) {
            setColorModeState(data.colorMode);
            writeStored(MODE_STORAGE_KEY, data.colorMode);
          }
        }
        return;
      }
      const isBootstrapAdmin =
        firebaseUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase() &&
        firebaseUser.emailVerified;
      const now = new Date().toISOString();
      const rawName = (firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Student').trim();
      const safeName = (rawName || 'Student').slice(0, 120);
      const safeEmail = (firebaseUser.email || `${firebaseUser.uid}@bongopathshala.local`).slice(0, 200);
      const safePhoto = (firebaseUser.photoURL || '').slice(0, 25000);
      const newProfile: UserProfile = {
        uid: firebaseUser.uid,
        fullName: safeName,
        email: safeEmail,
        photoURL: safePhoto,
        role: isBootstrapAdmin ? 'super_admin' : 'student',
        preferredLanguage: langRef.current,
        themeId: themeRef.current,
        colorMode: modeRef.current,
        onboardingComplete: false,
        suspended: false,
        selectedSubjects: [],
        dailyGoalMinutes: 60,
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(userRefDoc, newProfile);
      setProfile(newProfile);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${firebaseUser.uid}`);
    }
  }, []);

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      userRef.current = firebaseUser;
      syncAuthProviderState(firebaseUser);
      if (firebaseUser) {
        const shouldApplyPrefs = !hasHydratedRef.current;
        hasHydratedRef.current = true;
        try {
          await hydrateUserProfile(firebaseUser, shouldApplyPrefs);
        } catch {
          setAuthError('Could not load user profile from Firestore. Please check your connection and retry.');
        }
      } else {
        hasHydratedRef.current = false;
        setProfile(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [hydrateUserProfile, syncAuthProviderState]);

  const mapAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    const currentLang = langRef.current;
    switch (code) {
      case 'auth/popup-closed-by-user':
        return currentLang === 'bn'
          ? 'সাইন-ইন উইন্ডো বন্ধ হয়েছে। আবার চেষ্টা করুন এবং লগইন শেষ না হওয়া পর্যন্ত পপআপ খোলা রাখুন।'
          : 'Sign-in window was closed. Please try again and keep the popup open until sign-in finishes.';
      case 'auth/cancelled-popup-request':
        return currentLang === 'bn'
          ? 'আগের সাইন-ইন অনুরোধটি বাতিল হয়েছে। অনুগ্রহ করে একবারই ক্লিক করুন।'
          : 'Previous sign-in request was cancelled. Please tap Sign In once.';
      case 'auth/popup-blocked':
        return currentLang === 'bn' ? 'ব্রাউজার পপআপ ব্লক করেছে। পপআপ অনুমতি দিয়ে আবার চেষ্টা করুন।' : 'Popup was blocked by your browser. Please allow popups and try again.';
      case 'auth/unauthorized-domain':
        return currentLang === 'bn'
          ? 'এই অ্যান্ড্রয়েড অ্যাপে (localhost) Google পপআপ ডোমেইন অনুমোদিত নয়। এখনই লগইন করতে নিচের ইমেইল ও পাসওয়ার্ড ব্যবহার করুন (Google অ্যাকাউন্ট হলে "রিসেট" ট্যাব থেকে পাসওয়ার্ড সেট করে নিন)।'
          : 'Google popup sign-in is not authorized for this Android app origin (localhost) yet. Sign in instantly with Email & Password below (or use the Reset tab to set a password for your Google email).';
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return currentLang === 'bn' ? 'ইমেইল বা পাসওয়ার্ড সঠিক নয়।' : 'Invalid email or password.';
      case 'auth/invalid-email':
        return currentLang === 'bn' ? 'সঠিক ইমেইল ঠিকানা দিন।' : 'Please enter a valid email address.';
      case 'auth/email-already-in-use':
        return currentLang === 'bn' ? 'এই ইমেইলে আগেই একটি অ্যাকাউন্ট আছে।' : 'An account already exists with this email.';
      case 'auth/credential-already-in-use':
        return currentLang === 'bn'
          ? 'এই অ্যাকাউন্টটি ইতিমধ্যেই অন্য একটি বঙ্গ পাঠশালা অ্যাকাউন্টের সাথে যুক্ত আছে।'
          : 'This sign-in account is already linked to another Bongo Pathshala account.';
      case 'auth/account-exists-with-different-credential':
        return currentLang === 'bn'
          ? 'এই ইমেইলে অন্য একটি লগইন পদ্ধতি চালু আছে। আগে সেই পদ্ধতিতে লগইন করে সেটিংস থেকে অ্যাকাউন্ট যুক্ত করুন।'
          : 'An account already exists with this email using a different sign-in method. Sign in with that method first, then connect this account in Settings.';
      case 'auth/provider-already-linked':
        return currentLang === 'bn'
          ? 'এই লগইন পদ্ধতিটি আগেই যুক্ত করা আছে।'
          : 'This sign-in method is already connected.';
      case 'auth/no-such-provider':
        return currentLang === 'bn'
          ? 'এই লগইন পদ্ধতিটি বর্তমানে যুক্ত নেই।'
          : 'This sign-in method is not currently connected.';
      case 'auth/user-mismatch':
        return currentLang === 'bn'
          ? 'অনুগ্রহ করে বর্তমান লগইন করা অ্যাকাউন্টটি দিয়েই যাচাই করুন।'
          : 'Please verify using the same account you are currently signed in with.';
      case 'auth/too-many-requests':
        return currentLang === 'bn'
          ? 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।'
          : 'Too many attempts. Please wait a moment and try again.';
      case 'auth/operation-not-allowed':
        return currentLang === 'bn'
          ? 'Firebase Console-এ Email/Password লগইন চালু নেই। Authentication → Sign-in method থেকে Email/Password চালু করুন।'
          : 'Email/Password sign-in is not enabled in Firebase Console yet. Enable it under Authentication → Sign-in method.';
      case 'auth/weak-password':
        return currentLang === 'bn' ? 'কমপক্ষে ৬ অক্ষরের শক্তিশালী পাসওয়ার্ড দিন।' : 'Password must be at least 6 characters.';
      case 'auth/requires-recent-login':
        return currentLang === 'bn'
          ? 'নিরাপত্তার জন্য পুনরায় পরিচয় যাচাই করুন এবং আবার চেষ্টা করুন।'
          : 'For your security, please re-verify your identity and try again.';
      default:
        return err instanceof Error ? err.message : 'Authentication failed.';
    }
  };

  const makeAuthError = (err: unknown) => {
    const code = (err as { code?: string })?.code || '';
    const wrapped = new Error(mapAuthError(err)) as Error & { code?: string };
    wrapped.code = code;
    return wrapped;
  };

  const completeMobileGoogleCallback = useCallback(
    async (payload: GoogleAuthCallbackPayload) => {
      if (!payload?.hasCallback) return;
      if (payload.error) {
        const msg =
          payload.error === 'cancelled'
            ? langRef.current === 'bn'
              ? 'Google সাইন-ইন বাতিল করা হয়েছে।'
              : 'Google sign-in was cancelled.'
            : payload.error === 'expired'
            ? langRef.current === 'bn'
              ? 'সাইন-ইন সেশনের মেয়াদ শেষ হয়েছে। আবার চেষ্টা করুন।'
              : 'Sign-in session expired. Please try again.'
            : langRef.current === 'bn'
            ? 'Google সাইন-ইন সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।'
            : 'Could not complete Google sign-in. Please try again.';
        setAuthError(msg);
        showToast(msg, 'error');
        return;
      }
      if (!payload.code || !payload.codeVerifier) return;
      setAuthError(null);
      try {
        const res = await fetch(resolveApiUrl('/api/auth/mobile-exchange'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: payload.code,
            codeVerifier: payload.codeVerifier,
          }),
        });
        if (res.status === 404) {
          throw new Error(
            langRef.current === 'bn'
              ? 'Google সাইন-ইন ব্রিজটি এখনো সার্ভারে পাবলিশ করা হয়নি। অনুগ্রহ করে AI Studio থেকে অ্যাপটি আবার Publish করুন অথবা ইমেইল দিয়ে লগইন করুন।'
              : 'The Google sign-in bridge is not yet published on the live server. Please republish the app or sign in with Email.'
          );
        }
        const data = (await res.json().catch(() => ({}))) as {
          idToken?: string | null;
          accessToken?: string | null;
          error?: string;
        };
        if (!res.ok || (!data.idToken && !data.accessToken)) {
          throw new Error(
            data.error ||
              (langRef.current === 'bn'
                ? 'Google সাইন-ইন ভেরিফিকেশন ব্যর্থ হয়েছে।'
                : 'Google sign-in verification failed.')
          );
        }
        const googleCred = GoogleAuthProvider.credential(data.idToken || null, data.accessToken || null);
        const cred = await signInWithCredential(auth, googleCred);
        const additional = getAdditionalUserInfo(cred);
        const hasPassword = cred.user.providerData.some((p) => p.providerId === 'password');
        syncAuthProviderState(cred.user);
        if (additional?.isNewUser && !hasPassword && cred.user.email) {
          setNeedsPasswordSetup(true);
          showToast(
            langRef.current === 'bn'
              ? 'Google অ্যাকাউন্ট তৈরি হয়েছে! চাইলে এখনই একটি পাসওয়ার্ড সেট করে Email ও Google যুক্ত করুন।'
              : 'Welcome! You can now set a password to connect both Email & Google.',
            'success'
          );
        } else {
          showToast(langRef.current === 'bn' ? 'সফলভাবে Google দিয়ে সাইন ইন হয়েছে!' : 'Signed in with Google successfully!', 'success');
        }
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/account-exists-with-different-credential') {
          const pendingCred = err instanceof FirebaseError ? GoogleAuthProvider.credentialFromError(err) : null;
          const pendingEmail = (err as { customData?: { email?: string } })?.customData?.email || null;
          if (pendingCred && pendingEmail) {
            pendingGoogleCredRef.current = pendingCred;
            setPendingGoogleLinkEmail(pendingEmail);
          }
        }
        const msg = err instanceof Error ? err.message : mapAuthError(err);
        setAuthError(msg);
        showToast(msg, 'error');
      }
    },
    [showToast, syncAuthProviderState]
  );

  useEffect(() => {
    if (!isNativeAndroidApp() || !nativeGoogleAuth.isAvailable()) return;
    let active = true;
    let unsub: (() => void) | null = null;

    void nativeGoogleAuth.consumePendingCallback().then((pending) => {
      if (active && pending?.hasCallback) {
        void completeMobileGoogleCallback(pending);
      }
    });

    void nativeGoogleAuth
      .onAuthCallback((event) => {
        if (active && event?.hasCallback) {
          void completeMobileGoogleCallback(event);
        }
      })
      .then((fn) => {
        if (active) {
          unsub = fn;
        } else {
          fn?.();
        }
      });

    return () => {
      active = false;
      unsub?.();
    };
  }, [completeMobileGoogleCallback]);

  const loginWithGoogle = async () => {
    setAuthError(null);
    clearPendingGoogleLink();

    // Native Android APK: open real system browser (Chrome Custom Tab) to bypass WebView OAuth blocks
    if (isNativeAndroidApp()) {
      if (!nativeGoogleAuth.isAvailable()) {
        const oldApkMsg =
          langRef.current === 'bn'
            ? 'Google সাইন-ইন ব্যবহার করতে নতুন APK আপডেটটি ইনস্টল করুন, অথবা আপাতত নিচের ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করুন।'
            : 'Please install the latest APK update to use Google Sign-In, or log in with Email & Password below.';
        setAuthError(oldApkMsg);
        throw new Error(oldApkMsg);
      }
      try {
        const state = generateRandomBase64Url(24);
        const codeVerifier = generateRandomBase64Url(48);
        const challenge = await computePkceChallenge(codeVerifier);
        const base = getApiBaseUrl() || 'https://bongo-pathshala.ai.studio';
        const authUrl = `${base}/mobile-auth?state=${encodeURIComponent(state)}&challenge=${encodeURIComponent(challenge)}`;
        await nativeGoogleAuth.startSignIn({ authUrl, state, codeVerifier });
        showToast(
          langRef.current === 'bn'
            ? 'ব্রাউজারে Google অ্যাকাউন্ট নির্বাচন করুন—সফল হলে অ্যাপে স্বয়ংক্রিয়ভাবে লগইন হবে।'
            : 'Select your Google account in the browser—you will return to the app automatically.',
          'info'
        );
        return;
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : langRef.current === 'bn'
            ? 'ব্রাউজার খোলা যায়নি। অনুগ্রহ করে ইমেইল ও পাসওয়ার্ড ব্যবহার করুন।'
            : 'Could not open browser for Google sign-in. Please use Email & Password.';
        setAuthError(msg);
        throw new Error(msg);
      }
    }

    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const additional = getAdditionalUserInfo(cred);
      const hasPassword = cred.user.providerData.some((p) => p.providerId === 'password');
      syncAuthProviderState(cred.user);
      if (additional?.isNewUser && !hasPassword && cred.user.email) {
        setNeedsPasswordSetup(true);
        showToast(
          langRef.current === 'bn'
            ? 'Google অ্যাকাউন্ট তৈরি হয়েছে! চাইলে এখনই একটি পাসওয়ার্ড সেট করে Email ও Google যুক্ত করুন।'
            : 'Welcome! You can now set a password to connect both Email & Google.',
          'success'
        );
      } else {
        showToast(langRef.current === 'bn' ? 'সফলভাবে সাইন ইন হয়েছে।' : 'Signed in successfully.', 'success');
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const message = (err as Error)?.message || '';
      if (code === 'auth/unauthorized-domain' || message.includes('unauthorized-domain') || message.includes('popup')) {
        const altMsg =
          langRef.current === 'bn'
            ? 'এই ব্রাউজারে Google পপআপ সীমাবদ্ধ থাকলে নিচের ইমেইল ও পাসওয়ার্ড ব্যবহার করুন (অথবা "রিসেট" ট্যাবে পাসওয়ার্ড সেট করুন)।'
            : 'If Google popup is restricted here, please use Email & Password below (or set a password via the Reset tab).';
        setAuthError(altMsg);
        throw new Error(altMsg);
      }
      if (code === 'auth/account-exists-with-different-credential') {
        const pendingCred = err instanceof FirebaseError ? GoogleAuthProvider.credentialFromError(err) : null;
        const pendingEmail = (err as { customData?: { email?: string } })?.customData?.email || null;
        if (pendingCred && pendingEmail) {
          pendingGoogleCredRef.current = pendingCred;
          setPendingGoogleLinkEmail(pendingEmail);
        }
      }
      const msg = mapAuthError(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  };

  const loginWithEmail = async (email: string, password: string) => {
    setAuthError(null);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const pendingGoogle = pendingGoogleCredRef.current;
      if (pendingGoogle) {
        clearPendingGoogleLink();
        try {
          await linkWithCredential(cred.user, pendingGoogle);
          await cred.user.reload().catch(() => {});
          syncAuthProviderState(auth.currentUser || cred.user);
          showToast(
            langRef.current === 'bn'
              ? 'লগইন সম্পন্ন এবং Google অ্যাকাউন্ট স্বয়ংক্রিয়ভাবে যুক্ত হয়েছে!'
              : 'Signed in and connected your Google account automatically!',
            'success'
          );
          return;
        } catch {
          // Sign-in still succeeded; user can retry linking in Settings
        }
      }
      showToast(langRef.current === 'bn' ? 'সফলভাবে লগইন হয়েছে।' : 'Logged in successfully.', 'success');
    } catch (err) {
      const msg = mapAuthError(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  };

  const registerWithEmail = async (fullName: string, email: string, password: string) => {
    setAuthError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: fullName.trim() });
      await sendEmailVerification(cred.user).catch(() => {});
      showToast(
        langRef.current === 'bn'
          ? 'অ্যাকাউন্ট তৈরি হয়েছে। অনুগ্রহ করে ইমেইল যাচাই করুন।'
          : 'Account created. Please check your inbox to verify your email.',
        'success'
      );
    } catch (err) {
      const msg = mapAuthError(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  };

  const sendResetEmail = async (email: string) => {
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      showToast(
        langRef.current === 'bn' ? 'পাসওয়ার্ড রিসেট লিংক ইমেইলে পাঠানো হয়েছে।' : 'Password reset link sent to your email.',
        'success'
      );
    } catch (err) {
      const msg = mapAuthError(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  };

  const resendVerification = async () => {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      showToast(
        langRef.current === 'bn' ? 'যাচাই লিংক পুনরায় পাঠানো হয়েছে।' : 'Verification link resent.',
        'success'
      );
    } catch (err) {
      showToast(mapAuthError(err), 'error');
    }
  };

  const linkGoogleAccount = async () => {
    const current = auth.currentUser;
    if (!current) return;
    try {
      await linkWithPopup(current, googleProvider);
      await current.reload().catch(() => {});
      syncAuthProviderState(auth.currentUser);
      showToast(
        langRef.current === 'bn' ? 'Google অ্যাকাউন্ট সফলভাবে যুক্ত হয়েছে।' : 'Google account connected successfully.',
        'success'
      );
    } catch (err) {
      throw makeAuthError(err);
    }
  };

  const linkEmailAccount = async (email: string, password: string) => {
    const current = auth.currentUser;
    if (!current) return;
    const cleanEmail = (email || current.email || '').trim();
    if (!cleanEmail) {
      throw makeAuthError(new Error(langRef.current === 'bn' ? 'সঠিক ইমেইল ঠিকানা প্রয়োজন।' : 'A valid email address is required.'));
    }

    const syncAfterSuccess = async () => {
      await current.reload().catch(() => {});
      await current.getIdToken(true).catch(() => {});
      syncAuthProviderState(auth.currentUser || current);
      setNeedsPasswordSetup(false);
    };

    try {
      const alreadyHasPassword = current.providerData.some((p) => p.providerId === 'password');
      if (alreadyHasPassword) {
        try {
          await updatePassword(current, password);
        } catch (pwErr) {
          const pwCode = (pwErr as { code?: string })?.code || '';
          const hasGoogle = current.providerData.some((p) => p.providerId === 'google.com');
          if (pwCode === 'auth/requires-recent-login' && hasGoogle) {
            await reauthenticateWithPopup(current, googleProvider);
            await updatePassword(current, password);
          } else {
            throw pwErr;
          }
        }
        await syncAfterSuccess();
        showToast(
          langRef.current === 'bn'
            ? 'পাসওয়ার্ড সফলভাবে সংরক্ষিত হয়েছে!'
            : 'Password saved successfully!',
          'success'
        );
        return;
      }

      const credential = EmailAuthProvider.credential(cleanEmail, password);
      try {
        await linkWithCredential(current, credential);
      } catch (linkErr) {
        const linkCode = (linkErr as { code?: string })?.code || '';
        const hasGoogle = current.providerData.some((p) => p.providerId === 'google.com');

        if (linkCode === 'auth/requires-recent-login' && hasGoogle) {
          await reauthenticateWithPopup(current, googleProvider);
          await linkWithCredential(auth.currentUser || current, EmailAuthProvider.credential(cleanEmail, password));
        } else if (linkCode === 'auth/provider-already-linked') {
          await updatePassword(current, password);
        } else {
          throw linkErr;
        }
      }

      await syncAfterSuccess();
      showToast(
        langRef.current === 'bn'
          ? 'পাসওয়ার্ড সেট হয়েছে ও ইমেইল লগইন সংযুক্ত হয়েছে!'
          : 'Password saved and email sign-in connected!',
        'success'
      );
    } catch (err) {
      throw makeAuthError(err);
    }
  };

  const unlinkAccountProvider = async (providerId: 'google.com' | 'password') => {
    const current = auth.currentUser;
    if (!current) return;
    if (current.providerData.length <= 1) {
      throw new Error(
        langRef.current === 'bn'
          ? 'একমাত্র লগইন পদ্ধতিটি বিচ্ছিন্ন করা যাবে না। আগে অন্য একটি পদ্ধতি যুক্ত করুন।'
          : 'You cannot disconnect your only sign-in method. Connect another method first.'
      );
    }
    try {
      await unlink(current, providerId);
      await current.reload().catch(() => {});
      syncAuthProviderState(auth.currentUser);
      showToast(
        providerId === 'google.com'
          ? langRef.current === 'bn'
            ? 'Google অ্যাকাউন্ট বিচ্ছিন্ন করা হয়েছে।'
            : 'Google account disconnected.'
          : langRef.current === 'bn'
          ? 'ইমেইল পাসওয়ার্ড লগইন বিচ্ছিন্ন করা হয়েছে।'
          : 'Email & password sign-in disconnected.',
        'info'
      );
    } catch (err) {
      throw makeAuthError(err);
    }
  };

  const reauthenticateWithGoogle = async () => {
    const current = auth.currentUser;
    if (!current) return;
    try {
      await reauthenticateWithPopup(current, googleProvider);
      await current.reload().catch(() => {});
      syncAuthProviderState(auth.currentUser);
      showToast(langRef.current === 'bn' ? 'Google দিয়ে পরিচয় যাচাই হয়েছে।' : 'Identity verified with Google.', 'success');
    } catch (err) {
      throw makeAuthError(err);
    }
  };

  const reauthenticateWithEmailPassword = async (password: string) => {
    const current = auth.currentUser;
    if (!current || !current.email) return;
    try {
      const credential = EmailAuthProvider.credential(current.email, password);
      await reauthenticateWithCredential(current, credential);
      await current.reload().catch(() => {});
      syncAuthProviderState(auth.currentUser);
      showToast(langRef.current === 'bn' ? 'পাসওয়ার্ড দিয়ে পরিচয় যাচাই হয়েছে।' : 'Identity verified.', 'success');
    } catch (err) {
      throw makeAuthError(err);
    }
  };

  const changeAccountPassword = async (newPassword: string, currentPassword?: string) => {
    const current = auth.currentUser;
    if (!current) return;
    try {
      if (currentPassword && current.email) {
        const credential = EmailAuthProvider.credential(current.email, currentPassword);
        await reauthenticateWithCredential(current, credential);
      }
      try {
        await updatePassword(current, newPassword);
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        const hasGoogle = current.providerData.some((p) => p.providerId === 'google.com');
        if (code === 'auth/requires-recent-login' && !currentPassword && hasGoogle) {
          await reauthenticateWithPopup(current, googleProvider);
          await updatePassword(auth.currentUser || current, newPassword);
        } else {
          throw err;
        }
      }
      await current.reload().catch(() => {});
      syncAuthProviderState(auth.currentUser || current);
      showToast(
        langRef.current === 'bn' ? 'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে।' : 'Password updated successfully.',
        'success'
      );
    } catch (err) {
      throw makeAuthError(err);
    }
  };

  const logout = async () => {
    await signOut(auth);
    setProfile(null);
    syncAuthProviderState(null);
    hasHydratedRef.current = false;
    showToast(langRef.current === 'bn' ? 'সাইন আউট সম্পন্ন হয়েছে।' : 'Signed out.', 'info');
  };

  const saveProfile = async (updates: Partial<UserProfile>) => {
    const currentUser = userRef.current || auth.currentUser;
    if (!currentUser) return;
    const allowed: Partial<UserProfile> = {};
    if (typeof updates.fullName === 'string') {
      const trimmed = updates.fullName.trim();
      if (trimmed) allowed.fullName = trimmed.slice(0, 120);
    }
    if (typeof updates.photoURL === 'string') allowed.photoURL = updates.photoURL.slice(0, 25000);
    if (typeof updates.educationLevel === 'string') allowed.educationLevel = updates.educationLevel.slice(0, 64);
    if (typeof updates.classId === 'string') allowed.classId = updates.classId.slice(0, 64);
    if (typeof updates.groupName === 'string') allowed.groupName = updates.groupName.slice(0, 64);
    if (typeof updates.educationBoard === 'string') allowed.educationBoard = updates.educationBoard.slice(0, 64);
    if (typeof updates.targetExam === 'string') allowed.targetExam = updates.targetExam.slice(0, 64);
    if (typeof updates.targetYear === 'string') allowed.targetYear = updates.targetYear.slice(0, 16);
    if (typeof updates.dailyGoalMinutes === 'number' && Number.isFinite(updates.dailyGoalMinutes)) {
      allowed.dailyGoalMinutes = Math.max(15, Math.min(600, Math.round(updates.dailyGoalMinutes)));
    }
    if (typeof updates.bio === 'string') allowed.bio = updates.bio.slice(0, 240);
    if (typeof updates.institution === 'string') allowed.institution = updates.institution.slice(0, 160);
    if (updates.preferredLanguage === 'bn' || updates.preferredLanguage === 'en') {
      allowed.preferredLanguage = updates.preferredLanguage;
    }
    if (updates.themeId) allowed.themeId = updates.themeId;
    if (updates.colorMode) allowed.colorMode = updates.colorMode;
    if (typeof updates.onboardingComplete === 'boolean') allowed.onboardingComplete = updates.onboardingComplete;
    if (Array.isArray(updates.selectedSubjects)) {
      allowed.selectedSubjects = updates.selectedSubjects
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .slice(0, 20);
    }
    const now = new Date().toISOString();
    allowed.updatedAt = now;

    const userDocRef = doc(db, 'users', currentUser.uid);
    try {
      await updateDoc(userDocRef, allowed);
      setProfile((prev) => (prev ? { ...prev, ...allowed } : prev));
    } catch (error) {
      const code = (error as { code?: string })?.code || '';
      const msg = error instanceof Error ? error.message.toLowerCase() : '';
      if (code === 'not-found' || msg.includes('no document to update')) {
        try {
          const isBootstrapAdmin =
            currentUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase() &&
            currentUser.emailVerified;
          const baseName =
            allowed.fullName ||
            profile?.fullName ||
            currentUser.displayName?.trim() ||
            currentUser.email?.split('@')[0] ||
            'Student';
          const fallbackProfile: UserProfile = {
            uid: currentUser.uid,
            fullName: baseName.slice(0, 120) || 'Student',
            email: (currentUser.email || `${currentUser.uid}@bongopathshala.local`).slice(0, 200),
            photoURL: (allowed.photoURL ?? profile?.photoURL ?? currentUser.photoURL ?? '').slice(0, 25000),
            role: isBootstrapAdmin ? 'super_admin' : 'student',
            preferredLanguage: allowed.preferredLanguage || langRef.current,
            themeId: allowed.themeId || themeRef.current,
            colorMode: allowed.colorMode || modeRef.current,
            onboardingComplete: allowed.onboardingComplete ?? profile?.onboardingComplete ?? false,
            suspended: false,
            selectedSubjects: allowed.selectedSubjects ?? profile?.selectedSubjects ?? [],
            dailyGoalMinutes: allowed.dailyGoalMinutes ?? profile?.dailyGoalMinutes ?? 60,
            ...(allowed.educationLevel ? { educationLevel: allowed.educationLevel } : {}),
            ...(allowed.classId ? { classId: allowed.classId } : {}),
            ...(allowed.groupName ? { groupName: allowed.groupName } : {}),
            ...(allowed.educationBoard ? { educationBoard: allowed.educationBoard } : {}),
            ...(allowed.targetExam ? { targetExam: allowed.targetExam } : {}),
            ...(allowed.targetYear ? { targetYear: allowed.targetYear } : {}),
            ...(allowed.bio ? { bio: allowed.bio } : {}),
            ...(allowed.institution ? { institution: allowed.institution } : {}),
            createdAt: profile?.createdAt || now,
            updatedAt: now,
          };
          await setDoc(userDocRef, fallbackProfile);
          setProfile(fallbackProfile);
          return;
        } catch (createErr) {
          throw new Error(formatFirebaseError(createErr, langRef.current));
        }
      }
      try {
        handleFirestoreError(error, OperationType.UPDATE, `users/${currentUser.uid}`);
      } catch (wrapped) {
        throw new Error(formatFirebaseError(wrapped, langRef.current));
      }
    }
  };

  const deleteAccount = async () => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'users', user.uid));
      await deleteUser(user);
      setProfile(null);
      showToast(langRef.current === 'bn' ? 'অ্যাকাউন্ট মুছে ফেলা হয়েছে।' : 'Account deleted.', 'info');
    } catch (err) {
      throw new Error(mapAuthError(err));
    }
  };

  const refreshProfile = async () => {
    if (!user) return;
    await user.reload().catch(() => {});
    syncAuthProviderState(auth.currentUser);
    await hydrateUserProfile(auth.currentUser || user, false);
  };

  const isAdmin =
    Boolean(emailVerified) &&
    (user?.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase() ||
      profile?.role === 'admin' ||
      profile?.role === 'super_admin');

  const isTeacher = isAdmin || profile?.role === 'teacher';
  const isModerator = isAdmin || profile?.role === 'moderator';

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        t: TRANSLATIONS[lang],
        themeId,
        colorMode,
        setThemeId,
        setColorMode,
        toggleColorMode,
        user,
        profile,
        authReady,
        linkedProviders,
        providerDetails,
        emailVerified,
        needsPasswordSetup,
        dismissPasswordSetup,
        pendingGoogleLinkEmail,
        clearPendingGoogleLink,
        isAdmin,
        isTeacher,
        isModerator,
        authError,
        clearAuthError: () => setAuthError(null),
        loginWithGoogle,
        loginWithEmail,
        registerWithEmail,
        sendResetEmail,
        resendVerification,
        linkGoogleAccount,
        linkEmailAccount,
        unlinkAccountProvider,
        changeAccountPassword,
        reauthenticateWithGoogle,
        reauthenticateWithEmailPassword,
        logout,
        saveProfile,
        deleteAccount,
        refreshProfile,
        toast,
        showToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
