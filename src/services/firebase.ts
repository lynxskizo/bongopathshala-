import { initializeApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';
import { formatFirebaseErrorMessage } from '../utils/firebaseError';

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);

// CRITICAL: Explicit firestoreDatabaseId required for Enterprise/named database
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: { providerId?: string | null; email?: string | null }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const isProd = Boolean((import.meta as { env?: { PROD?: boolean } }).env?.PROD);
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: isProd
      ? {
          userId: auth.currentUser?.uid,
          emailVerified: auth.currentUser?.emailVerified,
        }
      : {
          userId: auth.currentUser?.uid,
          email: auth.currentUser?.email,
          emailVerified: auth.currentUser?.emailVerified,
          isAnonymous: auth.currentUser?.isAnonymous,
          tenantId: auth.currentUser?.tenantId,
          providerInfo:
            auth.currentUser?.providerData?.map((provider) => ({
              providerId: provider.providerId,
              email: provider.email,
            })) || [],
        },
    operationType,
    path,
  };
  if (!isProd) {
    console.error('Firestore Error:', JSON.stringify(errInfo));
  }
  throw new Error(JSON.stringify(errInfo));
}

export function formatFirebaseError(error: unknown, lang: 'bn' | 'en' = 'bn'): string {
  return formatFirebaseErrorMessage(error, auth.currentUser?.emailVerified ?? true, lang);
}

export function reportFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
  lang: 'bn' | 'en' = 'bn'
): string {
  try {
    handleFirestoreError(error, operationType, path);
  } catch (wrapped) {
    return formatFirebaseError(wrapped, lang);
  }
}

let connectionTested = false;
export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firestore connection check: client is offline. Verify Firebase configuration.');
    }
  }
}

export const BOOTSTRAP_ADMIN_EMAIL = 'lynxocrates@gmail.com';
