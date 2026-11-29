import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type FirestoreSettings,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

function createFirestoreClient() {
  try {
    return initializeFirestore(
      app,
      {
        experimentalAutoDetectLongPolling: true,
        useFetchStreams: false,
      } as FirestoreSettings & { useFetchStreams?: boolean },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreClient();
export const auth = getAuth(app);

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
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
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
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;

export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested) return;
  if (!isFirebaseConfigured()) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function isFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig?.apiKey && firebaseConfig?.authDomain && firebaseConfig?.projectId);
}

function sanitizeDocId(rawId: string, fallbackPrefix: string): string {
  const clean = rawId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return clean || `${fallbackPrefix}_${Date.now()}`;
}

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return Date.now();
}

export async function syncFirebaseUserProfileToFirestore(
  user: FirebaseUser,
  provider?: 'google' | 'password'
): Promise<void> {
  if (!user?.uid || !user?.email || !user.emailVerified) return;
  const userDocPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = (user.displayName || user.email.split('@')[0] || '').trim().slice(0, 100);
  const photoURL = (user.photoURL || '').trim().slice(0, 512);
  const resolvedProvider: 'google' | 'password' =
    provider ||
    (user.providerData?.some((p) => p.providerId === 'google.com') ? 'google' : 'password');

  let existsSnapshot = false;
  try {
    const snap = await getDoc(ref);
    existsSnapshot = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userDocPath);
  }

  if (existsSnapshot) {
    try {
      await updateDoc(ref, {
        ...(displayName ? { displayName } : {}),
        ...(photoURL ? { photoURL } : {}),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userDocPath);
    }
  } else {
    try {
      await setDoc(ref, {
        uid: user.uid,
        email: user.email.slice(0, 254),
        ...(displayName ? { displayName } : {}),
        ...(photoURL ? { photoURL } : {}),
        provider: resolvedProvider,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userDocPath);
    }
  }
}

export async function syncGoogleUserProfileToFirestore(user: FirebaseUser): Promise<void> {
  return syncFirebaseUserProfileToFirestore(user, 'google');
}

export interface FirestorePresetRecord {
  id: string;
  name: string;
  fromFormat: string;
  toFormat: string;
  notes?: string;
  createdAt: number;
}

export interface FirestoreConversionRecord {
  id: string;
  filename: string;
  fromFormat: string;
  toFormat: string;
  sizeBytes: number;
  success: boolean;
  durationMs: number;
  engineUsed: string;
  error?: string;
  timestamp: number;
}

async function ensureVerifiedFirebaseUserDoc(): Promise<FirebaseUser | null> {
  const user = auth.currentUser;
  if (!user?.uid || !user.emailVerified) return null;
  await syncFirebaseUserProfileToFirestore(user);
  return user;
}

export async function fetchFirestorePresets(): Promise<FirestorePresetRecord[]> {
  const user = auth.currentUser;
  if (!user?.uid || !user.emailVerified) return [];
  const colPath = `users/${user.uid}/presets`;
  try {
    const q = query(collection(db, 'users', user.uid, 'presets'), where('uid', '==', user.uid), limit(50));
    const snap = await getDocs(q);
    const items: FirestorePresetRecord[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        name: String(data.name || ''),
        fromFormat: String(data.fromFormat || ''),
        toFormat: String(data.toFormat || ''),
        ...(typeof data.notes === 'string' && data.notes ? { notes: data.notes } : {}),
        createdAt: timestampToMs(data.createdAt),
      };
    });
    return items.sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function saveFirestorePreset(preset: {
  id: string;
  name: string;
  fromFormat: string;
  toFormat: string;
  notes?: string;
}): Promise<void> {
  const user = await ensureVerifiedFirebaseUserDoc();
  if (!user) return;
  const cleanId = sanitizeDocId(preset.id, 'pre');
  const docPath = `users/${user.uid}/presets/${cleanId}`;
  const cleanName = preset.name.trim().slice(0, 80);
  const cleanFrom = preset.fromFormat.trim().toUpperCase().slice(0, 16);
  const cleanTo = preset.toFormat.trim().toUpperCase().slice(0, 16);
  const cleanNotes = preset.notes?.trim().slice(0, 120);
  if (!cleanName || !cleanFrom || !cleanTo) return;

  try {
    await setDoc(doc(db, 'users', user.uid, 'presets', cleanId), {
      id: cleanId,
      uid: user.uid,
      name: cleanName,
      fromFormat: cleanFrom,
      toFormat: cleanTo,
      ...(cleanNotes ? { notes: cleanNotes } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function deleteFirestorePreset(presetId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user?.uid || !user.emailVerified) return;
  const cleanId = sanitizeDocId(presetId, 'pre');
  const docPath = `users/${user.uid}/presets/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'presets', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function fetchFirestoreConversions(): Promise<FirestoreConversionRecord[]> {
  const user = auth.currentUser;
  if (!user?.uid || !user.emailVerified) return [];
  const colPath = `users/${user.uid}/conversions`;
  try {
    const q = query(collection(db, 'users', user.uid, 'conversions'), where('uid', '==', user.uid), limit(50));
    const snap = await getDocs(q);
    const items: FirestoreConversionRecord[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        filename: String(data.filename || 'file'),
        fromFormat: String(data.fromFormat || ''),
        toFormat: String(data.toFormat || ''),
        sizeBytes: typeof data.sizeBytes === 'number' ? data.sizeBytes : 0,
        success: Boolean(data.success),
        durationMs: typeof data.durationMs === 'number' ? data.durationMs : 0,
        engineUsed: String(data.engineUsed || 'converter'),
        ...(typeof data.error === 'string' && data.error ? { error: data.error } : {}),
        timestamp: timestampToMs(data.createdAt),
      };
    });
    return items.sort((a, b) => b.timestamp - a.timestamp);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function saveFirestoreConversion(record: {
  id?: string;
  filename: string;
  fromFormat: string;
  toFormat: string;
  sizeBytes: number;
  success: boolean;
  durationMs: number;
  engineUsed: string;
  error?: string;
}): Promise<void> {
  const user = await ensureVerifiedFirebaseUserDoc();
  if (!user) return;
  const cleanId = sanitizeDocId(
    record.id || `conv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    'conv'
  );
  const docPath = `users/${user.uid}/conversions/${cleanId}`;
  const filename = (record.filename || 'file').trim().slice(0, 200) || 'file';
  const fromFormat = (record.fromFormat || 'FILE').trim().toUpperCase().slice(0, 16) || 'FILE';
  const toFormat = (record.toFormat || 'FILE').trim().toUpperCase().slice(0, 16) || 'FILE';
  const engineUsed = (record.engineUsed || 'converter').trim().slice(0, 80) || 'converter';
  const cleanError = record.error?.trim().slice(0, 160);

  try {
    await setDoc(doc(db, 'users', user.uid, 'conversions', cleanId), {
      id: cleanId,
      uid: user.uid,
      filename,
      fromFormat,
      toFormat,
      sizeBytes: Math.max(0, Number(record.sizeBytes) || 0),
      success: Boolean(record.success),
      durationMs: Math.max(0, Math.round(Number(record.durationMs) || 0)),
      engineUsed,
      ...(cleanError ? { error: cleanError } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export interface FirestoreUserDirectoryRecord {
  uid: string;
  email: string;
  displayName?: string;
  provider: string;
  createdAt: number;
  updatedAt: number;
}

export interface FirestoreAdminRoleRecord {
  uid: string;
  email: string;
  grantedBy: string;
  createdAt: number;
}

export async function checkFirestoreIsAdmin(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user?.uid || !user.emailVerified) return false;
  if (user.email?.toLowerCase() === 'tikfyp60@gmail.com') return true;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function fetchFirestoreAllUsers(): Promise<FirestoreUserDirectoryRecord[]> {
  const user = auth.currentUser;
  if (!user?.uid || !user.emailVerified) return [];
  const isAdmin = await checkFirestoreIsAdmin();
  if (!isAdmin) return [];
  try {
    const q = query(collection(db, 'users'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid || d.id),
          email: String(data.email || ''),
          ...(typeof data.displayName === 'string' && data.displayName
            ? { displayName: data.displayName }
            : {}),
          provider: String(data.provider || 'password'),
          createdAt: timestampToMs(data.createdAt),
          updatedAt: timestampToMs(data.updatedAt),
        };
      })
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function fetchFirestoreAdmins(): Promise<FirestoreAdminRoleRecord[]> {
  const user = auth.currentUser;
  if (!user?.uid || !user.emailVerified) return [];
  const isAdmin = await checkFirestoreIsAdmin();
  if (!isAdmin) return [];
  try {
    const q = query(collection(db, 'admins'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid || d.id),
          email: String(data.email || ''),
          grantedBy: String(data.grantedBy || ''),
          createdAt: timestampToMs(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function grantFirestoreAdmin(targetUid: string, targetEmail: string): Promise<void> {
  const actor = auth.currentUser;
  if (!actor?.uid || !actor.emailVerified) {
    throw new Error('Verified Firebase administrator session required.');
  }
  const cleanUid = sanitizeDocId(targetUid, 'usr');
  const cleanEmail = targetEmail.trim().toLowerCase().slice(0, 254);
  if (!cleanEmail || cleanEmail.length < 3) {
    throw new Error('A valid verified email address is required.');
  }
  const docPath = `admins/${cleanUid}`;
  try {
    await setDoc(doc(db, 'admins', cleanUid), {
      uid: cleanUid,
      email: cleanEmail,
      grantedBy: actor.uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function revokeFirestoreAdmin(targetUid: string): Promise<void> {
  const actor = auth.currentUser;
  if (!actor?.uid || !actor.emailVerified) {
    throw new Error('Verified Firebase administrator session required.');
  }
  const cleanUid = sanitizeDocId(targetUid, 'usr');
  if (cleanUid === actor.uid) {
    throw new Error('You cannot revoke your own Firestore admin grant.');
  }
  const docPath = `admins/${cleanUid}`;
  try {
    await deleteDoc(doc(db, 'admins', cleanUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export function mapFirebaseAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  switch (code) {
    case 'EMAIL_NOT_VERIFIED':
      return 'Your email address is not verified yet. Please click the verification link sent to your inbox first.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before finishing.';
    case 'auth/cancelled-popup-request':
      return 'Another Google sign-in request is already open.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Please allow popups for this site and try again.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized for Google Sign-In in Firebase Auth.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using another sign-in method.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please sign in or check your inbox for the verification link.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/operation-not-allowed':
      return 'Firebase Email/Password sign-up is disabled in Firebase Console. Configure SMTP/RESEND_API_KEY on the server or enable Email/Password in Firebase Authentication.';
    case 'auth/too-many-requests':
      return 'Too many verification or sign-in requests. Please wait a minute and try again.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to Firebase authentication.';
    default:
      return (error as Error)?.message || 'Authentication failed. Please try again.';
  }
}

export async function signInWithGooglePopup(): Promise<{
  firebaseIdToken: string;
  firebaseUser: FirebaseUser;
}> {
  const result = await signInWithPopup(auth, googleProvider);
  const firebaseIdToken = await result.user.getIdToken();
  return { firebaseIdToken, firebaseUser: result.user };
}

export async function registerWithFirebaseEmail(
  email: string,
  password: string
): Promise<{ email: string }> {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await sendEmailVerification(cred.user);
  const registeredEmail = cred.user.email || email.trim();
  await signOut(auth);
  return { email: registeredEmail };
}

export async function signInWithFirebaseEmail(
  email: string,
  password: string
): Promise<{ firebaseIdToken: string; firebaseUser: FirebaseUser }> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  await cred.user.reload();
  if (!cred.user.emailVerified) {
    await signOut(auth);
    const err = new Error(
      'Your email address is not verified yet. Please click the verification link in your inbox before signing in.'
    ) as Error & { code?: string };
    err.code = 'EMAIL_NOT_VERIFIED';
    throw err;
  }
  const firebaseIdToken = await cred.user.getIdToken(true);
  return { firebaseIdToken, firebaseUser: cred.user };
}

export async function resendFirebaseVerification(
  email: string,
  password: string
): Promise<{ alreadyVerified: boolean; firebaseIdToken?: string; firebaseUser?: FirebaseUser }> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  await cred.user.reload();
  if (cred.user.emailVerified) {
    const firebaseIdToken = await cred.user.getIdToken(true);
    return { alreadyVerified: true, firebaseIdToken, firebaseUser: cred.user };
  }
  await sendEmailVerification(cred.user);
  await signOut(auth);
  return { alreadyVerified: false };
}

export async function signOutFirebase(): Promise<void> {
  try {
    await signOut(auth);
  } catch {
    // Non-fatal if user wasn't signed in with Firebase
  }
}
